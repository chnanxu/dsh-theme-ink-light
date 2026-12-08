import assert from "node:assert/strict";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { parseArgs } from "node:util";
import { prepareShader } from "@vgpu/wgsl/prepare";
import { effect, frame, init, target, timer } from "vgpu/node";
import { COMPOSER_SKINS, SEASON_SKINS, seasonAccent } from "../src/client/tokens.ts";

const { PNG } = createRequire(import.meta.resolve("vgpu"))("pngjs");
const { values } = parseArgs({
  options: {
    out: { type: "string", default: ".cache/composer-layer/render" },
    width: { type: "string", default: "720" },
    height: { type: "string", default: "116" },
    dpr: { type: "string", default: "2" },
    verify: { type: "boolean", default: false },
    benchmark: { type: "boolean", default: false },
  },
});
const width = Number(values.width);
const height = Number(values.height);
const dpr = Number(values.dpr);
assert(Number.isFinite(width) && width >= 160 && width <= 2400);
assert(Number.isFinite(height) && height >= 48 && height <= 600);
assert(Number.isFinite(dpr) && dpr >= 1 && dpr <= 2);
const out = resolve(values.out);
await mkdir(out, { recursive: true });
const source = prepareShader(
  await readFile("src/client/shaders/composer-material.wgsl", "utf8"),
  "composer-material.wgsl",
);
const gpu = await init({ requiredFeatures: values.benchmark ? ["timestamp-query"] : [] });
const reports = [];
const colors = (hex) => [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16));
const luminance = (rgb) =>
  rgb.reduce((sum, v, c) => {
    const s = v / 255;
    return (
      sum + (s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4) * [0.2126, 0.7152, 0.0722][c]
    );
  }, 0);
const contrast = (a, b) => {
  const [low, high] = [luminance(colors(a)), luminance(colors(b))].sort((x, y) => x - y);
  return (high + 0.05) / (low + 0.05);
};

try {
  const image = target(gpu, { size: [Math.round(width * dpr), Math.round(height * dpr)] });
  const material = effect(gpu, source, { blend: "premultiplied" });
  const gpuTimer = values.benchmark ? timer(gpu) : null;
  const span = gpuTimer?.span("composer");
  const started = performance.now();
  await material.compile(image);
  const compileMs = +(performance.now() - started).toFixed(2);
  let seasonIndex = 0;
  for (const [season, schemes] of Object.entries(COMPOSER_SKINS)) {
    for (const [scheme, skin] of Object.entries(schemes)) {
      const dark = scheme === "dark";
      const textRatio = contrast(SEASON_SKINS[season][scheme].secondary, skin.fill);
      const edgeRatio = contrast(skin.edge, skin.fill);
      for (const focus of [0, 1]) {
        const params = {
          viewport: [width, height, dpr, 12],
          state: [focus, dark ? 1 : 0, seasonIndex, 1],
          tint: [...seasonAccent(season, dark), 1],
          shape: [18, 16, 0.28, 0],
        };
        const submit = () => {
          material.set({ params });
          return frame(gpu, (f) =>
            f.pass(
              { target: image, clear: [0, 0, 0, 0], ...(span ? { timer: span } : {}) },
              material,
            ),
          );
        };
        const render = async () => {
          await submit().done;
          return image.color.read({ mipLevel: 0, region: "all" });
        };
        const pixels = await render();
        let maxAlpha = 0;
        let textMaxAlpha = 0;
        let clippedMaxAlpha = 0;
        let invalidPremultiplied = 0;
        const [pw, ph] = image.size;
        for (let y = 0; y < ph; y++) {
          for (let x = 0; x < pw; x++) {
            const i = (y * pw + x) * 4;
            const a = pixels[i + 3];
            maxAlpha = Math.max(maxAlpha, a);
            const cx = (x + 0.5) / dpr;
            const cy = (y + 0.5) / dpr;
            if (cx >= 16 && cx <= width - 16 && cy >= 16 && cy <= height - 16) {
              textMaxAlpha = Math.max(textMaxAlpha, a);
            }
            const qx = Math.abs(cx - width / 2) - width / 2 + 18;
            const qy = Math.abs(cy - height / 2) - height / 2 + 18;
            const distance =
              Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - 18;
            if (distance >= 0) clippedMaxAlpha = Math.max(clippedMaxAlpha, a);
            if (Math.max(pixels[i], pixels[i + 1], pixels[i + 2]) > a + 1) invalidPremultiplied++;
          }
        }
        if (values.verify) {
          assert(maxAlpha > 24, `${season}/${scheme}: 材质为空`);
          assert.equal(textMaxAlpha, 0, "材质进入文字安全区");
          assert.equal(clippedMaxAlpha, 0, "材质越过输入卡圆角");
          assert.equal(invalidPremultiplied, 0, "预乘 alpha 不合法");
          assert(edgeRatio >= 3, "输入卡边线对比度不足 3:1");
          assert(textRatio >= 4.5, "输入卡次要文字对比度不足 4.5:1");
          assert.deepEqual(await render(), pixels, "固定时刻渲染不确定");
          params.viewport[3] = 149;
          const later = await render();
          if (season === "winter" || season === "autumn")
            assert.deepEqual(later, pixels, "静态材质漂移");
          else assert.notDeepEqual(later, pixels, "动态材质没有运动");
          params.state[3] = 0;
          const still = await render();
          params.viewport[3] = 307;
          assert.deepEqual(await render(), still, "reduced motion 下材质发生运动");
          params.viewport[3] = 12;
          params.state[3] = 1;
        }
        let timing;
        if (gpuTimer && !focus) {
          await gpu.settled();
          const samples = [];
          const unsubscribe = gpuTimer.onResults((r) => samples.push(r.composer));
          for (let i = 0; i < 20; i++) {
            params.viewport[3] = 12 + i / 30;
            await submit().done;
            await gpu.settled();
            if (i === 3) samples.length = 0;
          }
          unsubscribe();
          samples.sort((a, b) => a - b);
          assert(samples.length >= 12);
          timing = {
            gpuSamples: samples.length,
            gpuP95Ms: +samples[Math.floor(samples.length * 0.95)].toFixed(3),
          };
          params.viewport[3] = 12;
        }
        const raw = new PNG({ width: pw, height: ph });
        const flat = new PNG({ width: pw, height: ph });
        const bg = colors(skin.fill);
        for (let i = 0; i < pixels.length; i += 4) {
          const alpha = pixels[i + 3] / 255;
          for (let c = 0; c < 3; c++) {
            raw.data[i + c] = alpha > 0 ? Math.round(pixels[i + c] / alpha) : 0;
            flat.data[i + c] = Math.round(pixels[i + c] + bg[c] * (1 - alpha));
          }
          raw.data[i + 3] = pixels[i + 3];
          flat.data[i + 3] = 255;
        }
        const name = `${season}-${scheme}-${focus ? "focus" : "idle"}`;
        await writeFile(`${out}/${name}.png`, PNG.sync.write(raw));
        await writeFile(`${out}/${name}-flat.png`, PNG.sync.write(flat));
        reports.push({
          season,
          scheme,
          focus,
          width,
          height,
          dpr,
          compileMs,
          maxAlpha,
          textMaxAlpha,
          clippedMaxAlpha,
          invalidPremultiplied,
          edgeRatio: +edgeRatio.toFixed(2),
          textRatio: +textRatio.toFixed(2),
          ...timing,
        });
      }
    }
    seasonIndex++;
  }
} finally {
  gpu.dispose();
}
await writeFile(`${out}/metrics.json`, JSON.stringify(reports, null, 2) + "\n");
console.log(JSON.stringify(reports, null, 2));
