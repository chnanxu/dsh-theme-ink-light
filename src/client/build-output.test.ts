/**
 * 产物契约测试。
 *
 * 宿主的客户端加载器只做一件事：把 client.js 当脚本执行，取
 * `window.__ModuleLoader__.load({ id, factory })`。工厂里的 `require`
 * 只认宿主自己那份种子模块，所以这里盯三件容易回归的东西：
 * 只 `require("react")`、没有别的说明符、整段在 factory 里而不是顶层执行。
 */

import { describe, expect, test } from "bun:test";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

import { composerMaterialShader, composerShader } from "./shaders/composer.generated";

// 这个文件在 src/client/ 下，仓库根在上两层。
const root = fileURLToPath(new URL("../..", import.meta.url));
const clientPath = `${root}plugin/client.js`;

const source = await readFile(clientPath, "utf8");

describe("plugin/client.js 产物", () => {
  test("只对 __ModuleLoader__ 暴露一个包", () => {
    expect(source).toContain("window.__ModuleLoader__.load(");
    expect(source).toContain('id: "dsh-theme-siji"');
    expect(source.indexOf("window.__ModuleLoader__.load(")).toBe(
      source.lastIndexOf("window.__ModuleLoader__.load("),
    );
  });

  test("factory 是函数且带 require 形参", () => {
    expect(source).toMatch(/factory:\s*\(require\)\s*=>\s*\{/);
  });

  test("require 只出现 react 这一个说明符", () => {
    const specifiers = [...source.matchAll(/require\(\s*["']([^"']+)["']\s*\)/g)].map(
      (match) => match[1],
    );
    expect(specifiers.length).toBeGreaterThan(0);
    expect([...new Set(specifiers)]).toEqual(["react"]);
  });

  test("产物不含 Node 内置模块与外部 import", () => {
    expect(source).not.toMatch(/require\(\s*["']node:/);
    expect(source).not.toMatch(/^\s*import\s/m);
  });

  test("样式表被内联成字符串而不是外部请求", () => {
    expect(source).not.toContain("@import url(");
    expect(source).toContain("siji-style");
  });

  test("WGSL 快照在打包后保持字节一致", () => {
    // 打包器会把 JSON 字符串改写成模板字符串；任何逐行缩进都会把 tab
    // 注入 WGSL 内容，让 vgpu 的 sourceChecksum 校验失败。
    expect(source).toContain(composerShader.wgsl);
    expect(source).toContain(composerMaterialShader.wgsl);
  });
});
