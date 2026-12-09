/**
 * 四季气象层与独立输入卡：共用 GPU device 和帧循环，各自持有 Surface / Effect。
 *
 * 会话区是「窗外」，输入框是「案头」。世界天气挂在 conversation.content 的
 * 独立底层，与滚动容器、sticky composer 平行；它不进入二者的滚动与合成层。
 * 输入卡保留自己的局部材质和 backdrop blur。逻辑几何取滚动视口的 client
 * 尺寸；天气的绘制层独立裁切到整个 content，覆盖 scrollbar gutter，正文中心留白。
 *
 * 生命周期：DSH 的 conversation.content 槽是 session-maybe scope，切换会话
 * 会整体重挂 ConversationContent。这里持有唯一的 canvas 节点，用
 * MutationObserver 发现新 DOM 后把同一张画布搬进新 content——DOM 移动不会重建
 * WebGPU 上下文，因此不必重新 init，也不再刷新才出现。
 *
 * 降级：拿不到 WebGPU、编译失败或任何一步抛错，只撤画布，保留 content 里的
 * CSS 气候底，主题照常工作。
 */

import { effect, frame, frameLoop, init, surface } from "vgpu";
import type { Effect, FrameLoopHandle, Gpu, Surface } from "vgpu";

import { createComposerSurface } from "./composer-surface";
import { getSeasonState, subscribeSeason, type Season } from "./season";
import { composerShader } from "./shaders/composer.generated";
import { seasonAccent } from "./tokens";
import type { Disposable } from "./types";

type Rgb = readonly [number, number, number];

const WORLD_CANVAS_ATTR = "data-siji-world-canvas";
const WORLD_WEATHER_ATTR = "data-siji-weather";
const TARGET_FPS = 30;
const RETRY_MS = 500;
const REDUCED_MOTION = "(prefers-reduced-motion: reduce)";

const SEASON_INDEX: Record<Season, number> = {
  spring: 0,
  summer: 1,
  autumn: 2,
  winter: 3,
};

/** 每季的气候标量：强度决定「天气有多重」，干燥度给秋的毛口留出差异。 */
const CLIMATE: Record<Season, { intensity: number; dryness: number }> = {
  spring: { intensity: 0.92, dryness: 0.15 },
  summer: { intensity: 0.95, dryness: 0.1 },
  autumn: { intensity: 0.86, dryness: 0.72 },
  winter: { intensity: 0.9, dryness: 0.05 },
};

interface LiveState {
  season: Season;
  accentLight: Rgb;
  accentDark: Rgb;
}

/** 一个会话列：天气归 content，几何取 scroll，输入卡材质归 card。 */
interface WorldHosts {
  readonly content: HTMLElement;
  readonly scroll: HTMLElement;
  readonly seat: HTMLElement;
  readonly card: HTMLElement;
}

interface World {
  readonly layer: HTMLElement;
  readonly canvas: HTMLCanvasElement;
  readonly weather: HTMLElement;
  readonly dpr: number;
  /** 降级后不再往 DOM 里塞空白画布，只留 CSS 气候底。 */
  drawable: boolean;
  hosts: WorldHosts | null;
  /** 上一次挂载对宿主元素做的内联样式改动的撤销函数。 */
  restyle: (() => void) | null;
  /** 输入框顶沿相对画布顶部的 CSS px；0 表示未知。 */
  composerTop: number;
  /** 文本列几何，单位 CSS px；0 表示宿主没给出，着色器回退估算。 */
  textHalf: number;
  textCenter: number;
  /** 输入卡相对表面的 xy / 宽高，用来把窗霜固定在真实卡片边缘。 */
  composer: [number, number, number, number];
  geometryKey: string;
  target: Surface | null;
  shader: Effect | null;
  /** 同步几何；返回这一帧是否可以绘制。 */
  sync(): boolean;
  uniforms(seconds: number): Record<string, number[]>;
}

function findWorldHosts(): WorldHosts | null {
  const contents = document.querySelectorAll<HTMLElement>("[data-conversation-content]");
  for (let index = contents.length - 1; index >= 0; index -= 1) {
    const content = contents[index];
    if (!content || !content.isConnected) continue;
    const card = content.querySelector<HTMLElement>("[data-composer-card]");
    if (!card) continue;
    const rect = card.getBoundingClientRect();
    if (rect.width < 160 || rect.height < 28) continue;
    const seat = card.closest<HTMLElement>("[data-composer-seat]") ?? content;
    const scroll = content.querySelector<HTMLElement>("[data-conversation-scroll]") ?? content;
    return { content, scroll, seat, card };
  }
  return null;
}

function prefersReducedMotion(): boolean {
  return window.matchMedia(REDUCED_MOTION).matches;
}

function isDarkTheme(): boolean {
  return document.body.hasAttribute("data-ds-dark-theme");
}

function clampDpr(max: number): number {
  return Math.min(window.devicePixelRatio || 1, max);
}

/** 文本列：读宿主已解析的 --dsh-chat-content-width，算半宽与中心。 */
function measureText(world: World, hosts: WorldHosts, width: number, offset: number): void {
  const raw = getComputedStyle(hosts.content).getPropertyValue("--dsh-chat-content-width");
  const parsed = Number.parseFloat(raw);
  const pixels = Math.max(width, 200);
  const center = offset + pixels * 0.5;
  const half = Number.isFinite(parsed) && parsed > 200 ? parsed * 0.5 : 0;
  world.textHalf = half > 0 ? Math.min(half, center - 12) : 0;
  world.textCenter = center;
  world.canvas.dataset.textHalf = world.textHalf.toFixed(1);
  world.canvas.dataset.textCenter = world.textCenter.toFixed(1);
}

function createWorld(state: LiveState): World {
  const layer = document.createElement("div");
  layer.setAttribute("data-siji-world-layer", "");
  layer.setAttribute("aria-hidden", "true");
  const canvas = document.createElement("canvas");
  canvas.setAttribute(WORLD_CANVAS_ATTR, "");
  canvas.setAttribute("aria-hidden", "true");

  const weather = document.createElement("div");
  weather.setAttribute(WORLD_WEATHER_ATTR, "");
  weather.dataset.season = getSeasonState().season;
  weather.setAttribute("aria-hidden", "true");

  for (const element of [weather, canvas]) {
    element.style.position = "absolute";
    element.style.pointerEvents = "none";
  }
  weather.style.zIndex = "-2";
  canvas.style.zIndex = "-1";

  const world: World = {
    layer,
    canvas,
    weather,
    dpr: clampDpr(2),
    drawable: true,
    hosts: null,
    restyle: null,
    composerTop: 0,
    textHalf: 0,
    textCenter: 0,
    composer: [0, 0, 0, 0],
    geometryKey: "",
    target: null,
    shader: null,
    sync: () => {
      const hosts = world.hosts;
      if (
        !hosts ||
        !hosts.content.isConnected ||
        !hosts.scroll.isConnected ||
        !hosts.seat.isConnected
      )
        return false;
      const scrollRect = hosts.scroll.getBoundingClientRect();
      const contentRect = hosts.content.getBoundingClientRect();
      const seatRect = hosts.seat.getBoundingClientRect();
      const cardRect = hosts.card.getBoundingClientRect();
      // 逻辑视口继续取 scroll.client*，保持正文/输入区坐标和滚动几何。
      // 绘制表面扩展到 content 的 padding box，覆盖原生 scrollbar gutter 与 2px 外边距。
      // 两张装饰面只存在于独立 contain:strict + overflow:clip 层，绝不参与滚动溢出。
      const viewportLeft = scrollRect.left + hosts.scroll.clientLeft;
      const paintLeft = contentRect.left + hosts.content.clientLeft;
      const paintTop = contentRect.top + hosts.content.clientTop;
      const width = hosts.content.clientWidth;
      const height = hosts.content.clientHeight;
      if (width < 80 || height < 80) return false;
      const composerTop = Math.max(0, Math.min(height, Math.round(seatRect.top - paintTop)));
      const cardLeft = Math.round(cardRect.left - paintLeft);
      const cardTop = Math.round(cardRect.top - paintTop);
      const cardWidth = Math.round(cardRect.width);
      const cardHeight = Math.round(cardRect.height);
      const textOffset = Math.round(viewportLeft - paintLeft);
      const viewportWidth = hosts.scroll.clientWidth;
      const key = `${textOffset}|${viewportWidth}|${width}|${height}|${composerTop}|${cardLeft}|${cardTop}|${cardWidth}|${cardHeight}`;
      if (key !== world.geometryKey) {
        world.geometryKey = key;
        for (const element of [weather, canvas]) {
          element.style.left = "0px";
          element.style.top = "0px";
          element.style.width = `${width}px`;
          element.style.height = `${height}px`;
        }
        world.composerTop = composerTop;
        world.composer = [cardLeft, cardTop, cardWidth, cardHeight];
        canvas.dataset.composerTop = composerTop.toFixed(0);
        measureText(world, hosts, viewportWidth, textOffset);
      }
      return world.drawable && canvas.isConnected;
    },
    uniforms: (seconds) => {
      const width = Math.max(world.canvas.clientWidth, 1);
      const height = Math.max(world.canvas.clientHeight, 1);
      const darkness = isDarkTheme() ? 1 : 0;
      const climate = CLIMATE[state.season];
      const accent = darkness > 0.5 ? state.accentDark : state.accentLight;
      return {
        viewport: [width, height, world.dpr, seconds],
        motion: [0, 0, darkness, world.composerTop],
        pointer: [0.5, 0.5, world.textHalf, world.textCenter],
        accent: [accent[0], accent[1], accent[2], 1],
        climate: [SEASON_INDEX[state.season], climate.intensity, climate.dryness, 1],
        composer: world.composer,
      };
    },
  };
  return world;
}

/** 只补叠层隔离。定位由宿主阶段样式和低优先级 CSS 默认值决定，不能写行内 position。 */
function isolate(element: HTMLElement): () => void {
  const computed = getComputedStyle(element);
  const previous = element.style.getPropertyValue("isolation");
  const priority = element.style.getPropertyPriority("isolation");
  const changedIsolation = computed.isolation !== "isolate";
  if (changedIsolation) element.style.isolation = "isolate";
  return () => {
    if (changedIsolation && element.style.isolation === "isolate") {
      if (previous) element.style.setProperty("isolation", previous, priority);
      else element.style.removeProperty("isolation");
    }
  };
}

function mountWorld(world: World, hosts: WorldHosts): void {
  const host = hosts.content;
  world.restyle?.();
  world.restyle = isolate(host);
  world.layer.appendChild(world.weather);
  if (world.drawable) world.layer.appendChild(world.canvas);
  host.appendChild(world.layer);
  world.hosts = hosts;
  world.geometryKey = "";
  world.sync();
}

/** 四季气象层：找不到会话列就每 500ms 再试，找到后由 MutationObserver 接管。 */
export function installSeasonSurfaces(
  onThemeChange?: (listener: () => void) => Disposable,
): Disposable {
  if (typeof document === "undefined") return () => {};

  const state: LiveState = {
    season: getSeasonState().season,
    accentLight: seasonAccent(getSeasonState().season, false),
    accentDark: seasonAccent(getSeasonState().season, true),
  };
  const world = createWorld(state);
  const composer = createComposerSurface();

  let disposed = false;
  let ready = false;
  let gpu: Gpu | null = null;
  let loop: FrameLoopHandle | null = null;
  let observer: MutationObserver | null = null;
  let resize: ResizeObserver | null = null;
  let retry = 0;
  let frameRequest = 0;
  let reduced = prefersReducedMotion();
  let visible = document.visibilityState === "visible";
  let unsubscribeSeason: (() => void) | null = null;
  let unsubscribeTheme: Disposable | null = null;

  const stopLoop = () => {
    loop?.stop();
    loop = null;
  };

  const drawStatic = () => {
    const target = world.target;
    const shader = world.shader;
    if (!ready || !gpu || !target || !shader) return;
    if (!world.sync()) return;
    const seconds = reduced ? 12 : performance.now() / 1000;
    shader.set({ params: world.uniforms(seconds) });
    void frame(gpu, (f) => {
      f.pass(target, shader);
      composer.draw(f, state.season, isDarkTheme(), seconds, reduced);
    });
  };

  const startLoop = () => {
    if (disposed || !ready || loop || reduced || !visible) return;
    if (!gpu || !world.target || !world.shader) return;
    if (!world.hosts || !world.canvas.isConnected) return;
    loop = frameLoop(
      gpu,
      (f) => {
        const target = world.target;
        const shader = world.shader;
        if (!target || !shader) return;
        if (!world.sync()) return;
        const seconds = performance.now() / 1000;
        shader.set({ params: world.uniforms(seconds) });
        f.pass(target, shader);
        composer.draw(f, state.season, isDarkTheme(), seconds, reduced);
      },
      { fps: TARGET_FPS },
    );
  };

  const refresh = () => {
    if (reduced) {
      drawStatic();
      return;
    }
    startLoop();
  };

  const attachHosts = (hosts: WorldHosts | null) => {
    if (hosts) {
      mountWorld(world, hosts);
      if (world.drawable) composer.mount(hosts.card, refresh);
      resize?.disconnect();
      // 在下一帧测量/写回，避免在 ResizeObserver 的布局通知里再次改变画布尺寸。
      resize = new ResizeObserver(schedule);
      resize.observe(hosts.content);
      resize.observe(hosts.scroll);
      resize.observe(hosts.seat);
      resize.observe(hosts.card);
      document.documentElement.dataset.sijiShader = ready
        ? "on"
        : world.drawable
          ? "loading"
          : "fallback";
      refresh();
      return;
    }
    world.layer.remove();
    composer.unmount();
    world.hosts = null;
    world.restyle?.();
    world.restyle = null;
    resize?.disconnect();
    resize = null;
    stopLoop();
    document.documentElement.dataset.sijiShader = "missing";
  };

  /** 找到当前会话列；DOM 被整体替换时把同一张画布搬过去。 */
  const ensure = (): boolean => {
    if (disposed) return false;
    const hosts = findWorldHosts();
    if (!hosts) {
      if (world.hosts) attachHosts(null);
      return false;
    }
    const same =
      world.hosts !== null &&
      world.hosts.content === hosts.content &&
      world.hosts.scroll === hosts.scroll &&
      world.hosts.seat === hosts.seat &&
      world.hosts.card === hosts.card &&
      world.layer.parentElement === hosts.content &&
      world.weather.parentElement === world.layer &&
      (!world.drawable ||
        (world.canvas.parentElement === world.layer &&
          composer.canvas.parentElement === hosts.card));
    if (same) {
      if (world.sync() && reduced) drawStatic();
      return true;
    }
    attachHosts(hosts);
    return true;
  };

  const schedule = () => {
    if (disposed || frameRequest) return;
    frameRequest = requestAnimationFrame(() => {
      frameRequest = 0;
      ensure();
    });
  };

  const startObserver = () => {
    observer = new MutationObserver((records) => {
      for (const record of records) {
        if (record.type === "attributes" && record.target === world.hosts?.content) {
          schedule();
          return;
        }
        for (const node of record.addedNodes) {
          if (
            node === world.layer ||
            node === world.canvas ||
            node === world.weather ||
            node === composer.canvas
          )
            continue;
          if (
            node instanceof Element &&
            (node.matches(
              "[data-conversation-content], [data-conversation-scroll], [data-composer-card], [data-composer-seat]",
            ) ||
              node.querySelector("[data-conversation-content], [data-composer-card]"))
          ) {
            schedule();
            return;
          }
        }
        for (const node of record.removedNodes) {
          if (
            node === world.layer ||
            node === world.canvas ||
            node === world.weather ||
            node === composer.canvas
          ) {
            schedule();
            return;
          }
          if (
            node instanceof Element &&
            (node === world.hosts?.content ||
              node === world.hosts?.seat ||
              node === world.hosts?.scroll ||
              node === world.hosts?.card ||
              node.querySelector?.("[data-composer-card]"))
          ) {
            schedule();
            return;
          }
        }
      }
    });
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["data-content-phase", "data-conversation-session"],
    });
  };

  const fallback = (error: unknown) => {
    ready = false;
    stopLoop();
    world.shader?.dispose();
    world.shader = null;
    world.target?.dispose();
    world.target = null;
    composer.dispose();
    gpu?.dispose();
    gpu = null;
    world.drawable = false;
    world.canvas.remove();
    document.documentElement.dataset.sijiShader = "fallback";
    console.warn("[siji] WebGPU 气象层未启用，保留 CSS 气候底：", error);
  };

  const cleanups: (() => void)[] = [];

  const boot = async () => {
    if (disposed || !world.drawable) return;
    try {
      const created = await init();
      if (disposed) {
        created.dispose();
        return;
      }
      gpu = created;
      const target = surface(gpu, world.canvas, {
        alphaMode: "premultiplied",
        clearColor: [0, 0, 0, 0],
        dpr: [1, world.dpr],
        label: "siji-world",
      });
      world.target = target;
      const shader = effect(gpu, composerShader, {
        label: "siji-world",
        blend: "premultiplied",
        set: { params: world.uniforms(performance.now() / 1000) },
      });
      world.shader = shader;
      await shader.compile(target);
      if (!disposed) await composer.prepare(created);
      if (disposed) {
        shader.dispose();
        target.dispose();
        created.dispose();
        gpu = null;
        world.shader = null;
        world.target = null;
        return;
      }
      ready = true;
      document.documentElement.dataset.sijiShader = "on";
      const onVisibility = () => {
        visible = document.visibilityState === "visible";
        if (visible) startLoop();
        else stopLoop();
      };
      document.addEventListener("visibilitychange", onVisibility);
      const motionQuery = window.matchMedia(REDUCED_MOTION);
      const onMotion = () => {
        reduced = motionQuery.matches;
        if (reduced) {
          stopLoop();
          drawStatic();
        } else {
          startLoop();
        }
      };
      motionQuery.addEventListener("change", onMotion);
      const detach = () => {
        document.removeEventListener("visibilitychange", onVisibility);
        motionQuery.removeEventListener("change", onMotion);
      };
      cleanups.push(detach);

      if (reduced) drawStatic();
      else startLoop();
    } catch (error) {
      if (!disposed) fallback(error);
    }
  };

  const waitForHosts = () => {
    if (disposed) return;
    if (ensure()) {
      startObserver();
      void boot();
      return;
    }
    retry = window.setTimeout(waitForHosts, RETRY_MS);
  };

  unsubscribeSeason = subscribeSeason(({ season }) => {
    state.season = season;
    state.accentLight = seasonAccent(season, false);
    state.accentDark = seasonAccent(season, true);
    world.weather.dataset.season = season;
    refresh();
  });
  unsubscribeTheme = onThemeChange?.(refresh) ?? null;

  waitForHosts();

  return () => {
    disposed = true;
    window.clearTimeout(retry);
    if (frameRequest) cancelAnimationFrame(frameRequest);
    for (const cleanup of cleanups) cleanup();
    cleanups.length = 0;
    unsubscribeSeason?.();
    unsubscribeTheme?.();
    stopLoop();
    observer?.disconnect();
    observer = null;
    resize?.disconnect();
    resize = null;
    world.shader?.dispose();
    world.shader = null;
    world.target?.dispose();
    world.target = null;
    composer.dispose();
    gpu?.dispose();
    gpu = null;
    world.canvas.remove();
    world.weather.remove();
    world.layer.remove();
    world.restyle?.();
    world.restyle = null;
    delete document.documentElement.dataset.sijiShader;
  };
}
