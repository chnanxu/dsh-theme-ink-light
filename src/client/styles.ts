/**
 * 自持样式表。
 *
 * 使用自有 data-siji-* 与宿主公开的 data-composer-* 标记，
 * 不引用宿主的哈希类名。季节玻璃变量由同一份配色表生成。
 * 样式随 entry 卸载一并摘除，不留残渣。
 */

import baseCss from "./styles/base.css";
import { SEASON_ORDER } from "./season";
import { COMPOSER_SKINS, SEASON_SKINS, composerGlassFill } from "./tokens";
import type { Disposable } from "./types";

export const STYLE_ID = "siji-style";

export const styleText =
  baseCss +
  SEASON_ORDER.map((season) =>
    (["light", "dark"] as const)
      .map((scheme) => {
        const skin = COMPOSER_SKINS[season][scheme];
        const selector = scheme === "dark" ? "body[data-ds-dark-theme]" : "body";
        return `:root[data-siji-season="${season}"] ${selector} {
          --siji-composer-fill: ${skin.fill};
          --siji-composer-glass: ${composerGlassFill(season, scheme === "dark")};
          --siji-composer-edge: ${skin.edge};
          --siji-composer-focus: ${SEASON_SKINS[season][scheme].brand};
        }`;
      })
      .join("\n"),
  ).join("\n");

/** 装一张自持样式表；返回摘除函数。重复调用会复用同一节点。 */
export function installStyle(): Disposable {
  const existing = document.getElementById(STYLE_ID);

  if (existing instanceof HTMLStyleElement) {
    existing.textContent = styleText;
    return () => existing.remove();
  }

  const element = document.createElement("style");
  element.id = STYLE_ID;
  element.textContent = styleText;
  document.head.append(element);

  return () => element.remove();
}
