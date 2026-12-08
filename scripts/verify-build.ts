/**
 * 校验：磁盘产物是否与当前 src/ 一致。只读，不写任何文件。
 *
 * 覆盖三层：
 *   src/client/shaders/composer.generated.ts  ← composer.wgsl
 *   plugin/client.js                          ← src/client/index.ts
 *   plugin/index.js                           ← src/index.ts
 *
 * 本地开发时在刷新页面 / 交付前跑一次，避免「源码改了但忘了 bun run build」。
 */

import { readFile } from "node:fs/promises";
import { relative } from "node:path";

import {
  buildClientSource,
  buildHostSource,
  buildShaderSource,
  clientOutPath,
  hostOutPath,
  root,
  shaderOutPath,
} from "./lib";

interface Target {
  label: string;
  path: string;
  expected: string;
}

interface Difference {
  line: number;
  actual: string | undefined;
  expected: string | undefined;
}

const targets: Target[] = [
  { label: "着色器快照", path: shaderOutPath, expected: await buildShaderSource() },
  { label: "客户端产物", path: clientOutPath, expected: await buildClientSource() },
  { label: "宿主产物", path: hostOutPath, expected: await buildHostSource() },
];

function truncate(line: string | undefined): string {
  if (line === undefined) return "（无）";
  const text = line.trim();
  return text.length > 100 ? `${text.slice(0, 100)}…` : text;
}

function firstDifference(actual: string, expected: string): Difference {
  const a = actual.split("\n");
  const b = expected.split("\n");
  let index = 0;
  while (index < a.length && index < b.length && a[index] === b[index]) index += 1;
  return { line: index + 1, actual: a[index], expected: b[index] };
}

let stale = 0;

for (const target of targets) {
  const file = relative(root, target.path);
  let actual: string | null = null;
  try {
    actual = await readFile(target.path, "utf8");
  } catch {
    // 文件不存在，按不同步处理。
  }

  if (actual === target.expected) {
    console.log(`✓ ${file}  ${target.label}`);
    continue;
  }

  stale += 1;
  if (actual === null) {
    console.log(`✗ ${file} 不存在（${target.label}）`);
    continue;
  }

  const diff = firstDifference(actual, target.expected);
  console.log(`✗ ${file} 与源码不同步（${target.label}），第一处差异在第 ${diff.line} 行`);
  console.log(`    磁盘: ${truncate(diff.actual)}`);
  console.log(`    应为: ${truncate(diff.expected)}`);
}

if (stale > 0) {
  console.error(`\n${stale} 个产物与源码不一致，先跑 bun run build。`);
  process.exit(1);
}

console.log("\n产物与源码一致。");
