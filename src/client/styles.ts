/**
 * 自持样式表。
 *
 * 全部选择器落在 `[data-ink-band]` 子树与两层 `#ink-light-optics` 之上，
 * 不引用宿主类名（宿主类名是哈希的），因此宿主改版不会把这里改坏。
 * 样式随 entry 卸载一并摘除，不留残渣。
 */

import baseCss from "./styles/base.css";
import type { Disposable } from "./types";

export const STYLE_ID = "ink-light-style";

/** 装一张自持样式表；返回摘除函数。重复调用会复用同一节点。 */
export function installStyle(): Disposable {
  const existing = document.getElementById(STYLE_ID);

  if (existing instanceof HTMLStyleElement) {
    existing.textContent = baseCss;
    return () => existing.remove();
  }

  const element = document.createElement("style");
  element.id = STYLE_ID;
  element.textContent = baseCss;
  document.head.append(element);

  return () => element.remove();
}
