/**
 * 光学叠层（T0：纯 CSS/SVG，零 GPU）。
 *
 * 一个 `position: fixed` 的只读容器，里面是颗粒与暗角两层。
 * 容器 `pointer-events: none`、`contain: strict`，且 `aria-hidden`，
 * 不参与命中测试、不进入无障碍树、不触发宿主布局回流。
 *
 * 同时这里做一次能力探测，把结果写到容器的 data 属性上：
 * 后续 T1(WebGL2) / T2(vgpu WebGPU) 只读这个结果决定是否接管这一层。
 */

import type { Disposable } from "./types";

export const OPTICS_ID = "ink-light-optics";

export interface Capabilities {
  /** `navigator.gpu` 存在（不代表拿得到 adapter）。 */
  readonly hasWebGpuApi: boolean;
  /** 建得起来 WebGL2 上下文（探测完立刻丢弃）。 */
  readonly hasWebGl2: boolean;
}

const GRAIN_SIZE = 168;

function grainUrl(): string {
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${GRAIN_SIZE}" height="${GRAIN_SIZE}">` +
    '<filter id="n"><feTurbulence type="fractalNoise" baseFrequency="0.82" numOctaves="3" stitchTiles="stitch"/>' +
    '<feColorMatrix type="saturate" values="0"/></filter>' +
    `<rect width="${GRAIN_SIZE}" height="${GRAIN_SIZE}" filter="url(#n)" opacity="0.6"/></svg>`;

  return `url("data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}")`;
}

function probeCapabilities(): Capabilities {
  const hasWebGpuApi =
    typeof navigator !== "undefined" && "gpu" in navigator && navigator.gpu !== null;

  let hasWebGl2 = false;
  try {
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("webgl2");
    hasWebGl2 = context !== null;
    // 用完立刻丢弃，避免探测本身占住一个 GPU 上下文。
    context?.getExtension("WEBGL_lose_context")?.loseContext();
  } catch {
    hasWebGl2 = false;
  }

  return { hasWebGpuApi, hasWebGl2 };
}

export function installOptics(): Disposable {
  const capabilities = probeCapabilities();
  const container = document.createElement("div");

  container.id = OPTICS_ID;
  container.setAttribute("aria-hidden", "true");
  container.dataset.inkOptics = "css";
  container.dataset.inkWebgpu = String(capabilities.hasWebGpuApi);
  container.dataset.inkWebgl2 = String(capabilities.hasWebGl2);
  container.style.setProperty("--ink-grain-url", grainUrl());

  for (const className of ["ink-grain", "ink-vignette"]) {
    const layer = document.createElement("div");
    layer.className = className;
    container.append(layer);
  }

  document.body.append(container);

  return () => container.remove();
}
