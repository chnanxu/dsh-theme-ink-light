/**
 * 输入框光学层：把一块 canvas 贴在 composer 的表面上，用 vgpu 跑一层光/墨。
 *
 * 交互与文本永远是 DOM 的事——这块 canvas 只负责「看起来」：`pointer-events: none`，
 * 作为第一个子节点插在表面背景之上、文本之下，不参与命中测试也不改变布局。
 * 找不到 composer、拿不到 WebGPU adapter、或任何一步抛错，都只是少一层皮肤，
 * 主题照常工作。
 *
 * 生命周期照 jizao 的 vgpu 封装来：预热编译 → 帧循环限频 → 页面不可见或滚出视口
 * 时停环 → prefers-reduced-motion 只渲一帧静态画面 → 卸载时按依赖反序释放。
 */

import { effect, frame, frameLoop, init, surface } from "vgpu";
import type { Effect, FrameLoopHandle, Gpu, Surface } from "vgpu";

import { composerShader } from "./shaders/composer.generated";
import type { Disposable } from "./types";

const CANVAS_ATTR = "data-ink-composer-canvas";
const MAX_DPR = 2;
const TARGET_FPS = 30;
const ATTACH_RETRY_MS = 400;
const ATTACH_GIVE_UP_MS = 10_000;
const REDUCED_MOTION = "(prefers-reduced-motion: reduce)";
const ACCENT: readonly [number, number, number] = [0.42, 0.53, 0.92];

interface LiveState {
  focus: number;
  focusTarget: number;
  energy: number;
  pointerX: number;
  pointerY: number;
  pointerOn: number;
}

interface Resources {
  gpu: Gpu | null;
  target: Surface | null;
  shader: Effect | null;
  loop: FrameLoopHandle | null;
}

/**
 * composer 的表面：从输入区往上找第一个「圆角、够高、够宽」的祖先。
 * 不认任何宿主类名——那些是哈希过的，换版本就变。
 */
function findComposerSurface(): HTMLElement | null {
  const field = document.querySelector<HTMLElement>(
    'textarea, [contenteditable="true"], [role="textbox"]',
  );
  if (!field) return null;

  let node: HTMLElement | null = field;
  for (let depth = 0; depth < 7 && node; depth += 1) {
    const style = getComputedStyle(node);
    const radius = Number.parseFloat(style.borderTopLeftRadius);
    const rect = node.getBoundingClientRect();
    if (radius >= 6 && rect.height >= 28 && rect.width >= 160) return node;
    node = node.parentElement;
  }

  // 圆角祖先找不到时退到输入区本身：宁可光斑小一圈，也不要整层缺席。
  return field;
}

function prefersReducedMotion(): boolean {
  return window.matchMedia(REDUCED_MOTION).matches;
}

const ENERGY_DECAY_PER_SECOND = 1.9;
const FOCUS_LERP_PER_SECOND = 9;

/** 能量随时间衰减、聚焦值缓动追近目标：动画靠时间推，不靠事件硬切。 */
function stepState(state: LiveState, deltaSeconds: number): void {
  const dt = Math.min(Math.max(deltaSeconds, 0), 0.1);
  state.energy = Math.max(0, state.energy - dt * ENERGY_DECAY_PER_SECOND);
  const target = state.focusTarget;
  state.focus += (target - state.focus) * Math.min(1, dt * FOCUS_LERP_PER_SECOND);
}

function buildUniforms(host: HTMLElement, state: LiveState, seconds: number) {
  const rect = host.getBoundingClientRect();
  const dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
  const darkness = document.body.hasAttribute("data-ds-dark-theme") ? 1 : 0;
  return {
    viewport: [Math.max(rect.width, 1), Math.max(rect.height, 1), dpr, seconds],
    motion: [state.focus, state.energy, darkness, state.pointerOn],
    pointer: [state.pointerX, state.pointerY, 0, 0],
    accent: [ACCENT[0], ACCENT[1], ACCENT[2], 1],
  };
}

/** 把固定定位的画布对齐到表面矩形；位置在每帧与尺寸变化时同步。 */
function syncGeometry(canvas: HTMLCanvasElement, host: HTMLElement): void {
  const rect = host.getBoundingClientRect();
  const style = canvas.style;
  style.width = `${Math.max(rect.width, 1)}px`;
  style.height = `${Math.max(rect.height, 1)}px`;
  style.left = `${rect.left}px`;
  style.top = `${rect.top}px`;
}

/**
 * 光学层画在视口层而不是表面内部：宿主表面通常是 isolate 的层叠上下文，
 * 里面还有自己带底色的子节点，塞进去的光很容易被盖住或裁掉。挂在 body 上
 * 用 pointer-events: none 盖住同一块矩形，既不会被遮住，也不吃任何点击。
 */
async function attach(host: HTMLElement): Promise<Disposable> {
  const canvas = document.createElement("canvas");
  canvas.setAttribute(CANVAS_ATTR, "");

  canvas.style.borderRadius = getComputedStyle(host).borderRadius || "inherit";
  document.body.appendChild(canvas);
  syncGeometry(canvas, host);

  const res: Resources = { gpu: null, target: null, shader: null, loop: null };
  const state: LiveState = {
    focus: 0,
    focusTarget: 0,
    energy: 0,
    pointerX: 0.5,
    pointerY: 0.6,
    pointerOn: 0,
  };
  let lastTick = performance.now();
  let resizeObserver: ResizeObserver | null = null;
  let intersectionObserver: IntersectionObserver | null = null;
  let onScreen = true;

  const stopLoop = () => {
    res.loop?.stop();
    res.loop = null;
  };
  const startLoop = () => {
    if (res.loop || !res.gpu || !res.shader || !res.target) return;
    if (prefersReducedMotion()) return;
    const { gpu, shader, target } = res;
    res.loop = frameLoop(
      gpu,
      (f) => {
        const now = performance.now();
        stepState(state, (now - lastTick) / 1000);
        lastTick = now;
        syncGeometry(canvas, host);
        shader.set({ params: buildUniforms(host, state, now / 1000) });
        f.pass(target, shader);
      },
      { fps: TARGET_FPS },
    );
  };
  const release = () => {
    stopLoop();
    res.shader?.dispose();
    res.shader = null;
    res.target?.dispose();
    res.target = null;
    res.gpu?.dispose();
    res.gpu = null;
    canvas.remove();
  };

  try {
    const gpu = await init();
    res.gpu = gpu;
    const target = surface(gpu, canvas, {
      alphaMode: "premultiplied",
      clearColor: [0, 0, 0, 0],
      dpr: [1, MAX_DPR],
      label: "ink-composer",
    });
    res.target = target;
    const shader = effect(gpu, composerShader, {
      label: "ink-composer",
      blend: "premultiplied",
      set: { params: buildUniforms(host, state, performance.now() / 1000) },
    });
    res.shader = shader;
    await shader.compile(target);
    document.documentElement.dataset.inkShader = "on";

    resizeObserver = new ResizeObserver(() => {
      syncGeometry(canvas, host);
      shader.set({ params: buildUniforms(host, state, performance.now() / 1000) });
    });
    resizeObserver.observe(host);

    if (prefersReducedMotion()) {
      // 不转动画：只画一帧定格的画面，保留质感但不占帧率。
      frame(gpu, (f) => {
        f.pass(target, shader);
      });
      canvas.setAttribute("data-static", "");
    } else {
      startLoop();
    }

    intersectionObserver = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        onScreen = entry ? entry.isIntersecting : true;
        if (onScreen && document.visibilityState === "visible") startLoop();
        else stopLoop();
      },
      { rootMargin: "96px 0px" },
    );
    intersectionObserver.observe(host);

    const onVisibility = () => {
      if (document.visibilityState === "visible" && onScreen) startLoop();
      else stopLoop();
    };
    document.addEventListener("visibilitychange", onVisibility);

    const onFocusIn = () => {
      state.focusTarget = 1;
    };
    const onFocusOut = () => {
      state.focusTarget = 0;
    };
    const onInput = () => {
      state.energy = Math.min(1, state.energy + 0.6);
    };
    const onPointerMove = (event: PointerEvent) => {
      const rect = host.getBoundingClientRect();
      if (rect.width < 1 || rect.height < 1) return;
      state.pointerX = (event.clientX - rect.left) / rect.width;
      state.pointerY = (event.clientY - rect.top) / rect.height;
      state.pointerOn = 1;
    };
    const onPointerLeave = () => {
      state.pointerOn = 0;
    };

    host.addEventListener("focusin", onFocusIn);
    host.addEventListener("focusout", onFocusOut);
    host.addEventListener("input", onInput, true);
    host.addEventListener("pointermove", onPointerMove);
    host.addEventListener("pointerleave", onPointerLeave);

    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      host.removeEventListener("focusin", onFocusIn);
      host.removeEventListener("focusout", onFocusOut);
      host.removeEventListener("input", onInput, true);
      host.removeEventListener("pointermove", onPointerMove);
      host.removeEventListener("pointerleave", onPointerLeave);
      intersectionObserver?.disconnect();
      intersectionObserver = null;
      resizeObserver?.disconnect();
      resizeObserver = null;
      release();
    };
  } catch (error) {
    release();
    throw error;
  }
}

/** 输入框光学层：找不到表面就慢慢放弃，绝不阻塞主题。 */
export function installComposerSurface(): Disposable {
  // 没有 DOM（单测、SSR 冒烟）时什么都不做。
  if (typeof document === "undefined") return () => {};

  let disposed = false;
  let teardown: Disposable | null = null;
  let timer = 0;
  const startedAt = performance.now();

  const attempt = (): void => {
    if (disposed) return;
    const host = findComposerSurface();
    if (!host) {
      if (performance.now() - startedAt < ATTACH_GIVE_UP_MS) {
        timer = window.setTimeout(attempt, ATTACH_RETRY_MS);
      } else {
        document.documentElement.dataset.inkShader = "missing";
      }
      return;
    }
    void attach(host).then(
      (dispose) => {
        if (disposed) dispose();
        else teardown = dispose;
      },
      (error: unknown) => {
        document.documentElement.dataset.inkShader = "error";
        console.warn("[ink-light] 输入框光学层未启用，仅保留 DOM 层：", error);
      },
    );
  };

  attempt();

  return () => {
    disposed = true;
    window.clearTimeout(timer);
    teardown?.();
    teardown = null;
  };
}
