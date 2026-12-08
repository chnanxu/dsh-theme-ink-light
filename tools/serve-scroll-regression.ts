/** bun tools/serve-scroll-regression.ts；浏览器打开输出地址，检查 window.__scrollRegression。 */
import { resolve } from "node:path";

// 布局测试不依赖 GPU 支持；完整调用生产 surface.ts，模拟 GPU 提交与帧循环。
const gpuStub = `
window.__layoutGpu = {fail:false,boots:0};
export async function init(){
  window.__layoutGpu.boots++;
  if(window.__layoutGpu.fail)throw new Error('Layout test: no WebGPU');
  return {dispose(){}};
}
export function surface(){return {dpr:Math.min(2,devicePixelRatio),dispose(){}};}
export function effect(){return {set(){},compile:async()=>{},dispose(){}};}
const f={pass(){}};
export function frame(gpu,cb){cb(f);return {done:Promise.resolve()};}
export function frameLoop(gpu,cb){
  let id=0,stopped=false;
  const tick=()=>{if(stopped)return;cb(f);id=requestAnimationFrame(tick);};
  id=requestAnimationFrame(tick);
  return {stop(){stopped=true;cancelAnimationFrame(id);}};
}
`;

async function buildEntry(native: boolean) {
  const build = await Bun.build({
    entrypoints: [resolve(import.meta.dir, "scroll-regression.ts")],
    target: "browser",
    format: "iife",
    loader: { ".css": "text" },
    plugins: native
      ? []
      : [
          {
            name: "layout-only-gpu",
            setup(builder) {
              builder.onResolve({ filter: /^vgpu$/ }, () => ({ path: "gpu", namespace: "layout" }));
              builder.onLoad({ filter: /.*/, namespace: "layout" }, () => ({
                contents: gpuStub,
                loader: "js",
              }));
            },
          },
        ],
  });
  if (!build.success) throw new AggregateError(build.logs, "布局回归入口构建失败");
  return build.outputs[0]!.text();
}
const js = await buildEntry(false);
const nativeJs = await buildEntry(true);
const server = Bun.serve({
  hostname: "127.0.0.1",
  port: Number(process.env.SIJI_LAYOUT_TEST_PORT ?? 3081),
  fetch(request) {
    const path = new URL(request.url).pathname;
    if (path === "/test.js" || path === "/gpu.js") {
      return new Response(path === "/gpu.js" ? nativeJs : js, {
        headers: { "content-type": "text/javascript" },
      });
    }
    return new Response(
      `<!doctype html><meta charset="utf-8"><body><script src="${path === "/gpu" ? "/gpu.js" : "/test.js"}"></script></body>`,
      {
        headers: { "content-type": "text/html" },
      },
    );
  },
});
console.log(`Layout regression: ${server.url}`);
