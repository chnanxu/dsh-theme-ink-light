import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

// 可选的本地测试工具，不进入插件或其安装依赖。
const modulePath = resolve(
  process.env.SIJI_TEST_PLAYWRIGHT ?? ".cache/browser-tools/node_modules/playwright/index.mjs",
);
const { webkit } = await import(pathToFileURL(modulePath).href);
const browser = await webkit.launch();
try {
  const reduced = process.env.SIJI_TEST_REDUCED === "1";
  const page = await browser.newPage({
    viewport: { width: 1440, height: 1000 },
    deviceScaleFactor: 2,
    reducedMotion: reduced ? "reduce" : "no-preference",
  });
  const errors = [];
  let resizeNotifications = 0;
  page.on("pageerror", (error) => {
    if (error.message === "ResizeObserver loop completed with undelivered notifications.") {
      resizeNotifications++;
    } else errors.push(String(error));
  });
  await page.goto(process.env.SIJI_TEST_URL ?? "http://127.0.0.1:3081/");
  await page.waitForFunction(() => window.__scrollRegression?.done);
  const report = await page.evaluate(() => window.__scrollRegression);
  assert(!report.error, report.error);
  assert.equal(errors.length, 0, JSON.stringify(errors));
  const out = resolve(".cache/verification/browser");
  await mkdir(out, { recursive: true });
  const mode = reduced ? "webkit-reduced" : "webkit";
  await writeFile(`${out}/${mode}.json`, JSON.stringify(report, null, 2) + "\n");
  assert(resizeNotifications <= 2, "ResizeObserver 布局通知没有收敛");
  console.log(
    JSON.stringify({ mode, cases: report.results.length, resizeNotifications, passed: true }),
  );
} finally {
  await browser.close();
}
