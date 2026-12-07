/**
 * WebGPU adapter 探测。
 *
 * `navigator.gpu` 存在不等于拿得到 adapter（无头浏览器、软件渲染、
 * 沙箱内起的 Chrome 都会拿到 null）。这一步的结果决定样式层：
 * 拿得到 → 后续按 vgpu 的生命周期接 WebGPU；拿不到 → 走 WebGL2 或留在 CSS。
 *
 * 探测超时 1.6s：失败路径绝不阻塞界面渲染。
 */

const PROBE_TIMEOUT_MS = 1600;

export type AdapterState = "checking" | "ok" | "none";

interface GpuLike {
  requestAdapter(options?: {
    powerPreference?: "low-power" | "high-performance";
  }): Promise<unknown>;
}

function readGpu(): GpuLike | null {
  if (typeof navigator === "undefined") return null;

  const gpu = (navigator as Navigator & { gpu?: GpuLike }).gpu;
  return typeof gpu?.requestAdapter === "function" ? gpu : null;
}

export async function probeAdapter(): Promise<Exclude<AdapterState, "checking">> {
  const gpu = readGpu();
  if (gpu === null) return "none";

  const timeout = new Promise<null>((resolve) => {
    setTimeout(() => resolve(null), PROBE_TIMEOUT_MS);
  });

  const request = Promise.resolve()
    .then(() => gpu.requestAdapter({ powerPreference: "high-performance" }))
    .catch(() => null);

  const adapter = await Promise.race([request, timeout]);
  return adapter === null || adapter === undefined ? "none" : "ok";
}
