/**
 * 令牌名校验：拿宿主真实声明过的名字对一遍。
 *
 * 插件里写成 `--dsw-alias-xxx` 是纯字符串，拼错了不会报错，只会静默失效——
 * 界面上表现为「某个面没变色」，很难定位。所以这里直接读安装目录里的
 * design-platform.css 与 gradient-shadow-text.css，逐个核对。
 *
 * 安装目录默认取 DSH_INSTALL_DIR；找不到就跳过（CI 里没有宿主安装包）。
 */

import { readFile } from "node:fs/promises";
import { join } from "node:path";

import { TOKENS } from "../src/client/tokens";

async function collectDeclaredNames(dir: string): Promise<Set<string> | null> {
  const names = new Set<string>();

  for (const file of ["design-platform.css", "gradient-shadow-text.css"]) {
    let css: string;
    try {
      css = await readFile(join(dir, file), "utf8");
    } catch {
      return null;
    }
    for (const match of css.matchAll(/(--dsw-[a-z0-9-]+)\s*:/g)) {
      const name = match[1];
      if (name !== undefined) names.add(name);
    }
  }

  return names;
}

// 宿主 CSS 由 scripts/extract-theme-css.sh 从 app.asar 导出（普通 node 读不了 asar）。
const dir = process.argv[2] ?? process.env.INK_THEME_CSS_DIR;
const declared = dir === undefined ? null : await collectDeclaredNames(dir);

if (declared === null) {
  console.log(
    "跳过：没有导出宿主 CSS（先跑 scripts/extract-theme-css.sh，或设置 INK_THEME_CSS_DIR）",
  );
  process.exit(0);
}

const missing = Object.keys(TOKENS).filter((name) => !declared.has(name));

if (missing.length > 0) {
  console.error(`有 ${missing.length} 个令牌在宿主里不存在：`);
  for (const name of missing) console.error(`  ${name}`);
  process.exit(1);
}

console.log(`令牌名全部有效：${Object.keys(TOKENS).length} 个`);
