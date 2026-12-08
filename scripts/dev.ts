/**
 * 本地开发监听：改 src/ 就重建 plugin/，刷新页面即可看到。
 *
 * - 启动先构建一遍，保证磁盘产物和源码一致；
 * - 监听 src/ 下的 ts/tsx/css/wgsl，去抖后串行重建；
 * - 构建期间的新改动排队，等当前这轮结束后再跑；
 * - 写入前比较内容，产物没变就不动文件。
 *
 * 用法：`bun run dev`，Ctrl-C 退出。改 scripts/ 需要重启本进程。
 */

import { watch } from "node:fs";
import { join } from "node:path";

import {
  buildClientSource,
  buildHostSource,
  buildShaderSource,
  clientOutPath,
  hostOutPath,
  root,
  shaderOutPath,
  writeIfChanged,
} from "./lib";

const DEBOUNCE_MS = 120;

let running = false;
let queued = false;
let timer: ReturnType<typeof setTimeout> | null = null;

async function buildAll(reason: string): Promise<void> {
  if (running) {
    queued = true;
    return;
  }

  running = true;
  const started = performance.now();

  try {
    const shader = await buildShaderSource();
    const shaderChanged = await writeIfChanged(shaderOutPath, shader);

    const [client, host] = await Promise.all([buildClientSource(), buildHostSource()]);
    const clientChanged = await writeIfChanged(clientOutPath, client);
    const hostChanged = await writeIfChanged(hostOutPath, host);

    const changed = [shaderChanged, clientChanged, hostChanged].filter(Boolean).length;
    const status = changed === 0 ? "产物无变化" : `已写入 ${changed} 个产物`;
    const ms = Math.round(performance.now() - started);
    console.log(`[${reason}] ${status}（${ms}ms）— 刷新页面查看`);
  } catch (error) {
    console.error(`[${reason}] 构建失败：`, error);
  } finally {
    running = false;
    if (queued) {
      queued = false;
      await buildAll("补齐改动");
    }
  }
}

await buildAll("启动");
console.log("监听 src/**/*.{ts,tsx,css,wgsl}，Ctrl-C 退出。");

const watcher = watch(join(root, "src"), { recursive: true }, (_event, filename) => {
  if (!filename) return;

  const file = filename.toString();
  // 构建会把着色器快照写回 src/，忽略它，避免自触发。
  if (file.endsWith(".generated.ts")) return;
  if (!/\.(?:ts|tsx|css|wgsl)$/.test(file)) return;

  if (timer) clearTimeout(timer);
  timer = setTimeout(() => {
    timer = null;
    void buildAll(file);
  }, DEBOUNCE_MS);
});

const stop = (): void => {
  watcher.close();
  process.exit(0);
};

process.on("SIGINT", stop);
process.on("SIGTERM", stop);
