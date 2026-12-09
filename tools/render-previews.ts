import assert from "node:assert/strict";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

import { composerPropertiesFor, sidebarPropertiesFor, tokenTableFor } from "../src/client/tokens";
import { SEASONS, type Season } from "../src/client/season";
import { withChrome } from "./chrome.mjs";
import { hostSidebar, accountFixtureCss, scopeHostCss } from "./host-sidebar";

const root = resolve(import.meta.dir, "..");
const cache = resolve(root, ".cache/previews");
await mkdir(cache, { recursive: true });
await mkdir(resolve(root, "assets"), { recursive: true });

async function render(args: string[]) {
  const child = Bun.spawn(["node", ...args], { cwd: root, stdout: "pipe", stderr: "inherit" });
  const output = await new Response(child.stdout).text();
  assert.equal(await child.exited, 0, `Native render failed: ${args[0]}`);
  const frames = JSON.parse(output);
  console.log(`✓ ${args[0]}: ${frames.length} verified frames`);
}

await render([
  "tools/render-weather.mjs",
  "--season",
  "all",
  "--width",
  "1120",
  "--height",
  "876",
  "--dpr",
  "1.5",
  "--verify",
  "--out",
  `${cache}/world`,
]);
await render(["tools/render-composer.mjs", "--verify", "--out", `${cache}/composer`]);
await render([
  "tools/render-composer.mjs",
  "--width",
  "313",
  "--verify",
  "--out",
  `${cache}/small-composer`,
]);

const styles = await Bun.build({
  entrypoints: [resolve(root, "src/client/styles.ts")],
  target: "browser",
  format: "esm",
  minify: true,
  loader: { ".css": "text" },
});
const sidebarModules = await Bun.build({
  entrypoints: [
    resolve(root, "src/client/sidebar.ts"),
    resolve(root, "src/client/controls-placement.ts"),
  ],
  target: "browser",
  format: "cjs",
});
assert(sidebarModules.success, "Sidebar modules could not be bundled");
const sidebarScripts = await Promise.all(sidebarModules.outputs.map((output) => output.text()));
assert(styles.success, "Styles could not be bundled");
const styleModule = await import(
  `data:text/javascript;base64,${Buffer.from(await styles.outputs[0]!.text()).toString("base64")}`
);
const hostCssDir = resolve(process.env.SIJI_HOST_CSS_DIR ?? ".cache/theme-css");
const sidebarCss = await Promise.all(
  ["sidebar", "workspace"].map(async (name) =>
    scopeHostCss(await readFile(resolve(hostCssDir, name + ".css"), "utf8"), name),
  ),
);
const css =
  (await readFile(resolve(hostCssDir, "design-platform.css"), "utf8")) +
  "\n" +
  sidebarCss.join("\n") +
  "\n" +
  accountFixtureCss +
  "\n" +
  styleModule.styleText +
  "\n" +
  (await readFile(resolve(import.meta.dir, "preview.css"), "utf8"));
const uri = async (file: string) =>
  `data:image/png;base64,${(await readFile(file)).toString("base64")}`;

const choices: Array<{ season: Season; dark: boolean; line: string; detail: string }> = [
  { season: "spring", dark: false, line: "细雨落在窗边", detail: "细雨 · 凝露玻璃" },
  { season: "summer", dark: true, line: "星光与流萤", detail: "远星 · 月光倒映" },
  { season: "autumn", dark: false, line: "风过，银杏轻落", detail: "叶脉 · 暖色磨砂" },
  { season: "winter", dark: true, line: "静候一场细雪", detail: "细雪 · 自然霜晶" },
];

function variables(season: Season, dark: boolean) {
  const scheme = dark ? "dark" : "light";
  return [
    ...Object.entries(tokenTableFor(season)).map(([name, value]) => [name, value[scheme]]),
    ...Object.entries(composerPropertiesFor(season, dark)),
    ...Object.entries(sidebarPropertiesFor(season, dark)),
  ]
    .map(([name, value]) => `${name}:${value}`)
    .join(";");
}

const gauge =
  '<svg viewBox="0 0 14 14" width="14" height="14" fill="none" stroke="currentColor"><path d="M2 11a5.5 5.5 0 1 1 10 0M7 8l3-3"/></svg>';
const database =
  '<svg viewBox="0 0 14 14" width="14" height="14" fill="none" stroke="currentColor"><ellipse cx="7" cy="3" rx="4.5" ry="2"/><path d="M2.5 3v7c0 2.7 9 2.7 9 0V3M2.5 6.5c0 2.7 9 2.7 9 0"/></svg>';
const ring =
  '<svg viewBox="0 0 14 14" width="14" height="14" fill="none" stroke="currentColor"><circle cx="7" cy="7" r="5" opacity=".3"/><path d="M7 2a5 5 0 0 1 3 1" stroke-width="2" stroke-linecap="round"/></svg>';

function composer(material: string, compact = false) {
  return `<div data-composer-card class="input-card"><img class="material-texture" src="${material}" alt=""><p class="placeholder">${compact ? "写下你的下一个想法…" : "发消息或创建任务，/ 调用指令，@ 文件或对话"}</p><div class="input-toolbar"><span><b class="round">＋</b>${compact ? "工作区" : "工作区内修改⌄"}</span><span>${compact ? "DeepSeek" : "deepseek-v4.1-flash · High⌄"}<b class="round send">↑</b></span></div></div>`;
}

function document(body: string, season: Season = "spring", dark = false) {
  return `<!doctype html><html lang="zh-CN" data-siji-season="${season}"><meta charset="utf-8"><title>四时 Siji</title><style>${css}</style><body ${dark ? "data-ds-dark-theme" : ""} style="${variables(season, dark)}">${body}</body></html>`;
}

const coverTiles: string[] = [];
const pages: Array<{ file: string; width: number; height: number; output: string }> = [];
for (const choice of choices) {
  const { season, dark } = choice;
  const scheme = dark ? "dark" : "light";
  const world = await uri(`${cache}/world/${season}-${scheme}-alpha.png`);
  const material = await uri(`${cache}/composer/${season}-${scheme}-idle.png`);
  const small = await uri(`${cache}/small-composer/${season}-${scheme}-idle.png`);
  const label = SEASONS[season].label;
  const app = `<div class="app"><aside class="preview-sidebar">${hostSidebar("web", label)}</aside><header class="app-header"><strong>四时主题预览</strong><span>对话　　轨迹　　上下文　　统计</span></header><main class="viewport"><img class="world-texture" src="${world}" alt=""><article class="transcript"><div class="user-message">帮我梳理一下仓库的目录和构建流程。</div><h2>源码与发布入口</h2><p>源码保存在 <code>src/</code>，构建后的插件位于 <code>plugin/</code>。主题会跟随本地季节变化，也可以在用户入口旁手动选择。</p><div class="tool-reading"><div><span>读取目录与配置</span><span>完成</span></div><i></i></div><p>季节状态、主题配色与输入框材质各有清晰的边界。正文保留安静的阅读空间，天气集中在页边。</p><div class="code">src/\n  client/\n    season.ts       季节与本地偏好\n    tokens.ts       四季明暗配色\n    surface.ts      天气与表面生命周期\n    shaders/        WGSL 材质</div><p>使用 <code>bun run build</code> 更新预构建产物，再运行 <code>bun run check</code> 检查类型、构建一致性与测试。</p><p>输入区与底部统计保持固定的层次，后方内容经过玻璃模糊后透出。每个季节都保留相同的布局与操作习惯。</p><div class="message-foot">已完成　·　示例会话</div><p>继续写下你的下一个想法。</p></article><footer class="preview-seat">${composer(material)}<div data-composer-dock class="preview-dock"><span data-composer-stat="activity"><span>${gauge}<span>1 轮 12 步 · 194 tok/s</span></span></span><span data-composer-stat="usage"><span>${database}<span>346K tok · 缓存 89%</span></span></span><span><button aria-haspopup="dialog">${ring}<span>9%</span></button></span></div></footer></main></div>`;
  const file = resolve(cache, `${season}.html`);
  await writeFile(file, document(app, season, dark));
  pages.push({ file, width: 1400, height: 940, output: `${season}.png` });
  coverTiles.push(
    `<section class="season-window" style="${variables(season, dark)}"><img class="window-weather" src="${world}" alt=""><div class="window-label">${label}<small>${SEASONS[season].english.toUpperCase()}<br>${dark ? "墨夜" : "纸白"}</small></div><div class="window-copy">${choice.line}<span>${choice.detail}</span></div>${composer(small, true)}<div class="window-foot">${SEASONS[season].name}</div></section>`,
  );
}

const cover = `<div class="cover"><div class="cover-top"><span>SEASONS, AT YOUR DESK.</span><span>DEEPSEEK HARNESS · THEME</span></div><div class="cover-heading"><h1>四时</h1><b>Siji</b><p>春雨、夏夜、秋叶与冬霜。</p></div><div class="season-windows">${coverTiles.join("")}</div><div class="cover-footer"><span>随季节换装<i></i>明暗配色<i></i>磨砂玻璃输入框</span><span>chnanxu / dsh-theme-siji</span></div></div>`;
const coverFile = resolve(cache, "cover.html");
await writeFile(coverFile, document(cover));
pages.unshift({ file: coverFile, width: 1600, height: 800, output: "cover.png" });
const iconFile = resolve(cache, "icon.html");
await writeFile(
  iconFile,
  document(
    '<div class="icon"><div class="icon-panes"><div></div><div></div><div></div><div></div></div><div class="icon-mark">四<br>时</div></div>',
  ),
);
pages.push({ file: iconFile, width: 512, height: 512, output: "icon.png" });

await withChrome(1600, 800, async (page) => {
  for (const entry of pages) {
    await page.send("Emulation.setDeviceMetricsOverride", {
      width: entry.width,
      height: entry.height,
      deviceScaleFactor: 1,
      mobile: false,
    });
    const url = pathToFileURL(entry.file).href;
    await page.send("Page.navigate", { url });
    let ready = false;
    for (let i = 0; i < 100; i++) {
      ready = await page.evaluate(
        `document.URL === ${JSON.stringify(url)} && document.readyState === "complete"`,
      );
      if (ready) break;
      await new Promise((resolveTick) => setTimeout(resolveTick, 50));
    }
    assert(ready, `Preview did not load: ${entry.output}`);
    if (["spring.png", "summer.png", "autumn.png", "winter.png"].includes(entry.output)) {
      await page.evaluate(`(() => {
        const modules = ${JSON.stringify(sidebarScripts)}.map(source => new Function('const module={exports:{}};'+source+';return module.exports;')());
        const {installSidebar}=modules.find(mod => mod.installSidebar);
        const {installControlsPlacement}=modules.find(mod => mod.installControlsPlacement);
        installSidebar();installControlsPlacement(document.querySelector('[data-siji-band]'));
        return true;
      })()`);
    }
    await page.evaluate(
      "Promise.all([...document.images].map(image => image.decode())).then(() => document.fonts.ready).then(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))).then(() => true)",
    );
    if (entry.output === "icon.png") {
      await page.send("Emulation.setDefaultBackgroundColorOverride", {
        color: { r: 0, g: 0, b: 0, a: 0 },
      });
    }
    const { data } = await page.send("Page.captureScreenshot", {
      format: "png",
      captureBeyondViewport: false,
    });
    await writeFile(resolve(root, "assets", entry.output), Buffer.from(data, "base64"));
    console.log(`✓ assets/${entry.output} (${entry.width}×${entry.height})`);
  }
});
