import type { Disposable } from "./types";

const SIDEBAR = "data-siji-sidebar";

/** 只给宿主侧栏加可撤销标记；不移动 React 节点，不依赖 CSS Module 类名。 */
export function installSidebar(): Disposable {
  let marked = new Set<HTMLElement>();
  const locate = () => {
    const next = new Set<HTMLElement>();
    for (const toggle of document.querySelectorAll("[data-sidebar-toggle]")) {
      // Web 的 logoRow 与 macOS 的 topStrip 都是 SidebarRoot 的直接子项。
      const root = toggle.closest("[data-window-drag]")?.parentElement;
      if (root instanceof HTMLElement) next.add(root);
    }
    for (const root of marked) if (!next.has(root)) root.removeAttribute(SIDEBAR);
    for (const root of next) if (!marked.has(root)) root.setAttribute(SIDEBAR, "");
    marked = next;
  };
  locate();
  const observer = new MutationObserver(locate);
  observer.observe(document.body, { childList: true, subtree: true });
  return () => {
    observer.disconnect();
    for (const root of marked) root.removeAttribute(SIDEBAR);
    marked.clear();
  };
}
