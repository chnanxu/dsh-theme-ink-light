/**
 * 渲染层自检条。
 *
 * 挂在 `conversation.composer.dock` 里（list / session 作用域），
 * 职责只有一个：告诉使用者当前样式层落在 CSS 还是 WebGPU。
 * 它同时是 T2 光学层将来的挂载锚点——canvas 会插在这条带与 composer 之间。
 *
 * 动效只碰 transform / opacity：WAAPI 的这两类属性走合成器，
 * 不在主线程重排，也因此全程不需要常驻 will-change。
 */

// 经典 JSX 运行时（tsconfig 里 `jsx: "react"`）：只产生 `require("react")` 这一个
// 说明符。换成自动运行时会产生 `require("react/jsx-runtime")`，而宿主的模块表
// 只认宿主自己提供的那份 `react`，子路径会解析失败。
import * as React from "react";

import { probeAdapter, type AdapterState } from "./gpu";
import { OPTICS_ID } from "./optics";

const CELL_COUNT = 12;
const CELL_STAGGER_MS = 18;
const PULSE_DURATION_MS = 900;
const SWEEP_DURATION_MS = 260;
const PRESS_DURATION_MS = 180;

const SWEEP_EASING = "cubic-bezier(0.2, 0, 0, 1)";
const PRESS_EASING = "cubic-bezier(0.34, 1.56, 0.64, 1)";

function prefersReducedMotion(): boolean {
  try {
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  } catch {
    return false;
  }
}

function chipText(adapter: AdapterState): string {
  switch (adapter) {
    case "ok":
      return "webgpu ✓";
    case "none":
      return "webgpu ✗";
    default:
      return "webgpu …";
  }
}

type ShaderState = "on" | "missing" | "error" | "off";

/** data-ink-shader 由光学层写入：on 已挂载、missing 找不到输入框、error 起不来。 */
function readShaderState(): ShaderState {
  const value = document.documentElement.dataset.inkShader;
  if (value === "on" || value === "missing" || value === "error") return value;
  return "off";
}

function shaderLabel(state: ShaderState): string {
  switch (state) {
    case "on":
      return "✓";
    case "missing":
      return "无表面";
    case "error":
      return "✗";
    default:
      return "…";
  }
}

function chipState(adapter: AdapterState): "yes" | "no" | "idle" {
  if (adapter === "ok") return "yes";
  if (adapter === "none") return "no";
  return "idle";
}

export function InkBand() {
  const [pulsing, setPulsing] = React.useState(false);
  const [adapter, setAdapter] = React.useState<AdapterState>("checking");
  const [shader, setShader] = React.useState<ShaderState>("off");
  const buttonRef = React.useRef<HTMLButtonElement | null>(null);

  // 只探一次；卸载后不再写状态，也不留计时器。
  React.useEffect(() => {
    let alive = true;

    void probeAdapter().then((result) => {
      if (!alive) return;
      setAdapter(result);
      const optics = document.getElementById(OPTICS_ID);
      if (optics !== null) optics.dataset.inkWebgpuAdapter = result;
    });

    return () => {
      alive = false;
    };
  }, []);

  // 光学层是异步挂载的：每秒读一次宿主标记，直到拿到确定结果就停。
  React.useEffect(() => {
    if (shader === "on" || shader === "missing" || shader === "error") return;
    const timer = window.setInterval(() => {
      const next = readShaderState();
      if (next !== "off") setShader(next);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [shader]);

  // 阶梯点亮是瞬态，自己走回静息。
  React.useEffect(() => {
    if (!pulsing) return undefined;
    const timer = window.setTimeout(() => setPulsing(false), PULSE_DURATION_MS);
    return () => window.clearTimeout(timer);
  }, [pulsing]);

  // 签名动效：朱砂扫光 + 按压回弹，监听器与动画都在 cleanup 里收回。
  React.useEffect(() => {
    const button = buttonRef.current;
    const sweep = button?.querySelector<HTMLSpanElement>(".ink-sweep");
    if (button === null || !sweep) return undefined;

    let sweepAnimation: Animation | null = null;
    let pressAnimation: Animation | null = null;

    const handlePointerDown = () => {
      if (prefersReducedMotion()) return;

      sweepAnimation?.cancel();
      pressAnimation?.cancel();

      sweepAnimation = sweep.animate(
        [
          { transform: "translateX(-100%)", opacity: 0 },
          { transform: "translateX(-40%)", opacity: 0.9, offset: 0.42 },
          { transform: "translateX(100%)", opacity: 0 },
        ],
        { duration: SWEEP_DURATION_MS, easing: SWEEP_EASING },
      );

      pressAnimation = button.animate([{ transform: "scale(0.965)" }, { transform: "scale(1)" }], {
        duration: PRESS_DURATION_MS,
        easing: PRESS_EASING,
      });
    };

    button.addEventListener("pointerdown", handlePointerDown);
    return () => {
      button.removeEventListener("pointerdown", handlePointerDown);
      sweepAnimation?.cancel();
      pressAnimation?.cancel();
    };
  }, []);

  const startPulse = React.useCallback(() => setPulsing(true), []);

  const cells = Array.from({ length: CELL_COUNT }, (_, index) => (
    <span
      key={index}
      className="ink-cell"
      style={{
        transitionDelay: `${pulsing ? index * CELL_STAGGER_MS : (CELL_COUNT - 1 - index) * 14}ms`,
      }}
    />
  ));

  return (
    <div data-ink-band="" data-phase={pulsing ? "running" : "idle"}>
      <span className="ink-cells">{cells}</span>
      <span className="ink-label">
        样式层 <b>{adapter === "ok" ? "WebGPU" : "CSS"}</b>
      </span>
      <span className="ink-grow" />
      <span
        className="ink-chip"
        data-state={chipState(adapter)}
        title="navigator.gpu.requestAdapter()"
      >
        {chipText(adapter)}
      </span>
      <span
        className="ink-chip"
        data-state={shader === "on" ? "yes" : shader === "error" ? "no" : "idle"}
        title="输入框光学层：documentElement.dataset.inkShader"
      >
        光 {shaderLabel(shader)}
      </span>
      <span className="ink-grow" />
      <button ref={buttonRef} type="button" className="ink-btn" onClick={startPulse}>
        <span className="ink-sweep" />
        演示
      </button>
    </div>
  );
}
