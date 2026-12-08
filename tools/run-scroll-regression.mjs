import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { chromePath } from "./chrome.mjs";

const profile = await mkdtemp(join(tmpdir(), "siji-layout-test-"));
const chrome = spawn(
  await chromePath(),
  [
    "--headless=new",
    "--remote-debugging-port=0",
    `--user-data-dir=${profile}`,
    "--no-first-run",
    "--no-default-browser-check",
    "--disable-background-timer-throttling",
    "--disable-renderer-backgrounding",
    "--enable-unsafe-webgpu",
    "about:blank",
  ],
  { stdio: ["ignore", "ignore", "pipe"] },
);
let socket;
const deadline = setTimeout(() => chrome.kill("SIGTERM"), 45000);
try {
  const endpoint = await new Promise((resolveEndpoint, reject) => {
    let stderr = "";
    chrome.stderr.on("data", (chunk) => {
      stderr += chunk;
      const match = /DevTools listening on (ws:\/\/[^\s]+)/.exec(stderr);
      if (match) resolveEndpoint(match[1]);
    });
    chrome.once("error", reject);
    chrome.once("exit", (code) => reject(new Error(`Test Chrome exited: ${code}`)));
  });
  socket = new WebSocket(endpoint);
  await new Promise((resolveOpen, reject) => {
    socket.addEventListener("open", resolveOpen, { once: true });
    socket.addEventListener("error", reject, { once: true });
  });
  let nextId = 0;
  const pending = new Map();
  const exceptions = [];
  const consoleMessages = [];
  socket.onmessage = (event) => {
    const message = JSON.parse(event.data);
    if (message.method === "Runtime.consoleAPICalled") {
      consoleMessages.push(
        message.params.args.map((arg) => arg.value ?? arg.description).join(" "),
      );
    }
    if (message.method === "Runtime.exceptionThrown")
      exceptions.push(message.params.exceptionDetails);
    const p = pending.get(message.id);
    if (!p) return;
    pending.delete(message.id);
    if (message.error) p.reject(new Error(JSON.stringify(message.error)));
    else p.resolve(message.result);
  };
  const send = (method, params = {}, sessionId) =>
    new Promise((resolveMessage, reject) => {
      const id = ++nextId;
      pending.set(id, { resolve: resolveMessage, reject });
      socket.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }));
    });
  const { targetInfos } = await send("Target.getTargets");
  const page = targetInfos.find((t) => t.type === "page");
  const { sessionId } = await send("Target.attachToTarget", {
    targetId: page.targetId,
    flatten: true,
  });
  const pageSend = (method, params) => send(method, params, sessionId);
  await pageSend("Runtime.enable");
  await pageSend("Emulation.setDeviceMetricsOverride", {
    width: 1440,
    height: 1000,
    deviceScaleFactor: 2,
    mobile: false,
  });
  if (process.env.SIJI_TEST_REDUCED === "1") {
    await pageSend("Emulation.setEmulatedMedia", {
      features: [{ name: "prefers-reduced-motion", value: "reduce" }],
    });
  }
  const nativeGpu = process.env.SIJI_TEST_NATIVE === "1";
  await pageSend("Page.navigate", {
    url: process.env.SIJI_TEST_URL ?? `http://127.0.0.1:3081/${nativeGpu ? "gpu" : ""}`,
  });
  const read = async (expression) => {
    const response = await pageSend("Runtime.evaluate", { expression, returnByValue: true });
    if (response.exceptionDetails) throw new Error(JSON.stringify(response.exceptionDetails));
    return response.result.value;
  };
  let report;
  for (let i = 0; i < 180; i++) {
    report = await read("window.__scrollRegression");
    if (report?.done) break;
    await new Promise((resolveTick) => setTimeout(resolveTick, 150));
  }
  assert(report?.done, "浏览器回归未完成");
  assert(!report.error, JSON.stringify({ error: report.error, consoleMessages }));
  assert.equal(exceptions.length, 0, JSON.stringify(exceptions));
  const out = resolve(".cache/verification/browser");
  await mkdir(out, { recursive: true });
  const name =
    (process.env.SIJI_TEST_REDUCED === "1" ? "reduced" : "normal") + (nativeGpu ? "-gpu" : "");
  await writeFile(`${out}/${name}.json`, JSON.stringify(report, null, 2) + "\n");
  console.log(JSON.stringify({ mode: name, ...report }, null, 2));
  await send("Browser.close");
} finally {
  clearTimeout(deadline);
  socket?.close();
  if (chrome.exitCode === null) chrome.kill("SIGTERM");
  await new Promise((resolveExit) => {
    if (chrome.exitCode !== null) resolveExit();
    else chrome.once("exit", resolveExit);
  });
  await rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
}
