// 真 WebGPU 离屏渲染，与插件共用 WGSL。无需启动页面或开发服务器。
// node tools/render-weather.mjs --season winter --theme dark --verify
// --source old.wgsl --out .cache/before 可在相同几何与时间下做对照。
import assert from "node:assert/strict";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { parseArgs } from "node:util";
import { prepareShader } from "@vgpu/wgsl/prepare";
import { effect, frame, init, target, timer } from "vgpu/node";

// PNG 编码器随 vgpu CLI 一起安装；工具复用它，浏览器产物不引入它。
const { PNG } = createRequire(import.meta.resolve("vgpu"))("pngjs");
const { values } = parseArgs({
  options: {
    source: { type: "string", default: "src/client/shaders/composer.wgsl" },
    out: { type: "string", default: ".cache/weather" },
    season: { type: "string", default: "winter" },
    theme: { type: "string", default: "both" },
    width: { type: "string", default: "1200" },
    height: { type: "string", default: "840" },
    dpr: { type: "string", default: "1" },
    time: { type: "string", default: "12" },
    verify: { type: "boolean", default: false },
    benchmark: { type: "boolean", default: false },
  },
});

const width = Number(values.width);
const height = Number(values.height);
const dpr = Number(values.dpr);
const seconds = Number(values.time);
assert(Number.isInteger(width) && width >= 160 && width <= 4096);
assert(Number.isInteger(height) && height >= 160 && height <= 4096);
assert(Number.isFinite(dpr) && dpr >= 0.5 && dpr <= 2);
assert(Number.isFinite(seconds));

const seasons = ["spring", "summer", "autumn", "winter"];
// 与四季令牌的纸底一致；PNG 为纯材质静帧，不绘制宿主 UI 或 CSS 保底层。
const paperColors = {
  spring: { light: [244, 243, 236], dark: [15, 20, 17] },
  summer: { light: [242, 244, 242], dark: [12, 20, 28] },
  autumn: { light: [242, 237, 225], dark: [18, 16, 13] },
  winter: { light: [245, 246, 243], dark: [11, 16, 21] },
};
const themes = values.theme === "both" ? ["light", "dark"] : [values.theme];
const selected = values.season === "all" ? seasons : [values.season];
assert(selected.every((season) => seasons.includes(season)));
assert(themes.every((theme) => ["light", "dark"].includes(theme)));

const source = await readFile(values.source, "utf8");
const shaderSource = prepareShader(source, "composer.wgsl");
const out = resolve(values.out);
await mkdir(out, { recursive: true });

const physicalWidth = Math.round(width * dpr);
const physicalHeight = Math.round(height * dpr);
const textHalf = Math.min(360, width * 0.5 - 24);
const composerWidth = Math.min(720, width - 40);
const composer = [(width - composerWidth) / 2, height - 164, composerWidth, 116];
const composerTop = height - 188;
const gpu = await init({ requiredFeatures: values.benchmark ? ["timestamp-query"] : [] });
const results = [];

try {
  const image = target(gpu, { size: [physicalWidth, physicalHeight] });
  const weather = effect(gpu, shaderSource, { blend: "premultiplied" });
  const gpuTimer = values.benchmark ? timer(gpu) : null;
  const gpuSpan = gpuTimer?.span("weather");
  const start = performance.now();
  await weather.compile(image);
  const compileMs = performance.now() - start;

  for (const season of selected) {
    for (const theme of themes) {
      const dark = theme === "dark";
      const params = {
        viewport: [width, height, dpr, seconds],
        motion: [0, 0, dark ? 1 : 0, composerTop],
        pointer: [0.5, 0.5, textHalf, width / 2],
        accent: [0.3, 0.42, 0.52, 1],
        climate: [seasons.indexOf(season), 0.9, season === "autumn" ? 0.72 : 0.05, 1],
        ...(source.includes("composer: vec4f") ? { composer } : {}),
      };
      weather.set({ params });
      const submit = () =>
        frame(gpu, (f) => {
          f.pass(
            { target: image, clear: [0, 0, 0, 0], ...(gpuSpan ? { timer: gpuSpan } : {}) },
            (p) => p.draw(weather),
          );
        });
      const render = async () => {
        const submitted = submit();
        await submitted.done;
        return image.color.read({ mipLevel: 0, region: "all" });
      };
      const renderStart = performance.now();
      const pixels = await render();
      const renderAndReadMs = performance.now() - renderStart;
      let maxAlpha = 0;
      let centerMaxAlpha = 0;
      let inputMaxAlpha = 0;
      let litPixels = 0;
      let invalidPremultiplied = 0;
      for (let y = 0; y < physicalHeight; y++) {
        for (let x = 0; x < physicalWidth; x++) {
          const i = (y * physicalWidth + x) * 4;
          const alpha = pixels[i + 3];
          maxAlpha = Math.max(maxAlpha, alpha);
          if (alpha > 12) litPixels++;
          if (Math.max(pixels[i], pixels[i + 1], pixels[i + 2]) > alpha + 1) {
            invalidPremultiplied++;
          }
          const cssX = (x + 0.5) / dpr;
          const cssY = (y + 0.5) / dpr;
          if (Math.abs(cssX - width / 2) < textHalf - 6 && cssY < composerTop - 24) {
            centerMaxAlpha = Math.max(centerMaxAlpha, alpha);
          }
          if (
            cssX > composer[0] + 28 &&
            cssX < composer[0] + composer[2] - 28 &&
            cssY > composer[1] + 28 &&
            cssY < composer[1] + composer[3] - 28
          ) {
            inputMaxAlpha = Math.max(inputMaxAlpha, alpha);
          }
        }
      }

      if (values.verify) {
        assert(maxAlpha > 20, `${season}/${theme}: 气象层为空`);
        assert.equal(centerMaxAlpha, 0, `${season}/${theme}: 天气进入正文安全区`);
        assert.equal(invalidPremultiplied, 0, `${season}/${theme}: 预乘 alpha 不合法`);
        assert.equal(inputMaxAlpha, 0, `${season}/${theme}: 天气进入输入框内侧 28px 的文字区`);
        const repeated = await render();
        assert.deepEqual(repeated, pixels, `${season}/${theme}: 固定时间渲染不确定`);
        if (season === "winter") {
          params.climate[3] = 0;
          weather.set({ params });
          const frost = await render();
          params.viewport[3] = seconds + 137;
          weather.set({ params });
          const laterFrost = await render();
          assert.deepEqual(laterFrost, frost, "霜/积雪随时间发生移动");
          params.climate[3] = 1;
          weather.set({ params });
          const laterSnow = await render();
          assert.notDeepEqual(laterSnow, pixels, "飘雪没有随时间移动");
          params.viewport[3] = seconds;
          weather.set({ params });
        }
      }

      let timing;
      if (gpuTimer) {
        await gpu.settled();
        const samples = [];
        const unsubscribe = gpuTimer.onResults((spans) => samples.push(spans.weather));
        for (let i = 0; i < 28; i++) {
          params.viewport[3] = seconds + i / 30;
          weather.set({ params });
          await submit().done;
          await gpu.settled();
          if (i === 3) samples.length = 0;
        }
        unsubscribe();
        params.viewport[3] = seconds;
        weather.set({ params });
        assert(samples.length >= 12, "GPU timestamp 样本不足");
        samples.sort((a, b) => a - b);
        timing = {
          gpuSamples: samples.length,
          gpuMedianMs: +samples[Math.floor(samples.length * 0.5)].toFixed(3),
          gpuP95Ms:
            +samples[Math.min(samples.length - 1, Math.floor(samples.length * 0.95))].toFixed(3),
        };
      }

      // 原始像素是预乘 alpha；PNG 需要直通 alpha。
      const raw = new PNG({ width: physicalWidth, height: physicalHeight });
      const paper = new PNG({ width: physicalWidth, height: physicalHeight });
      const bg = paperColors[season][theme];
      for (let i = 0; i < pixels.length; i += 4) {
        const alpha = pixels[i + 3] / 255;
        for (let c = 0; c < 3; c++) {
          raw.data[i + c] = alpha > 0 ? Math.round(pixels[i + c] / alpha) : 0;
          paper.data[i + c] = Math.round(pixels[i + c] + bg[c] * (1 - alpha));
        }
        raw.data[i + 3] = pixels[i + 3];
        paper.data[i + 3] = 255;
      }
      const name = `${season}-${theme}`;
      await writeFile(`${out}/${name}.png`, PNG.sync.write(paper));
      await writeFile(`${out}/${name}-alpha.png`, PNG.sync.write(raw));
      results.push({
        season,
        theme,
        width,
        height,
        dpr,
        seconds,
        compileMs: +compileMs.toFixed(2),
        renderAndReadMs: +renderAndReadMs.toFixed(2),
        maxAlpha,
        centerMaxAlpha,
        inputMaxAlpha,
        invalidPremultiplied,
        litPixels,
        ...timing,
        path: `${out}/${name}.png`,
      });
    }
  }
} finally {
  gpu.dispose();
}
await writeFile(`${out}/metrics.json`, JSON.stringify(results, null, 2) + "\n");
console.log(JSON.stringify(results, null, 2));
