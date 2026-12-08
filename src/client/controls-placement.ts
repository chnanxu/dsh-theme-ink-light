/** 在用户入口右侧给四时留位；只标记宿主容器，不移动 React 管理的 DOM。 */
import type { Disposable } from "./types";

const FOOT_ATTR = "data-siji-controls-foot";
const ACCOUNT_ATTR = "data-siji-controls-account";
const INLINE_ATTR = "data-siji-controls-inline";
const INLINE_MIN_WIDTH = 144;

export function installControlsPlacement(root: HTMLElement): Disposable {
  const outlet = root.closest('[data-slot="sidebar.footer.action"]');
  const foot = outlet?.parentElement?.parentElement;
  if (!foot) return () => {};

  let account: HTMLElement | null = null;
  let lastHeight = "";
  const measure = () => {
    if (!account) return;
    const height = `${account.getBoundingClientRect().height}px`;
    // 不在账户容器上使用 size containment，避免改变其 fixed 设置面板的定位基准。
    foot.toggleAttribute(INLINE_ATTR, foot.clientWidth >= INLINE_MIN_WIDTH);
    if (height === lastHeight) return;
    lastHeight = height;
    foot.style.setProperty("--siji-account-height", height);
  };
  const resize = new ResizeObserver(measure);
  const locate = () => {
    const next = foot.querySelector('[data-slot="sidebar.settings"]')?.parentElement ?? null;
    if (account === next) return;
    resize.disconnect();
    account?.removeAttribute(ACCOUNT_ATTR);
    account = next;
    foot.toggleAttribute(FOOT_ATTR, account !== null);
    if (account) {
      account.setAttribute(ACCOUNT_ATTR, "");
      resize.observe(foot);
      resize.observe(account);
      measure();
    } else {
      foot.removeAttribute(INLINE_ATTR);
    }
  };
  locate();
  const observer = new MutationObserver(locate);
  observer.observe(foot, { childList: true, subtree: true });
  return () => {
    observer.disconnect();
    resize.disconnect();
    account?.removeAttribute(ACCOUNT_ATTR);
    foot.removeAttribute(FOOT_ATTR);
    foot.removeAttribute(INLINE_ATTR);
    foot.style.removeProperty("--siji-account-height");
  };
}
