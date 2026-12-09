/**
 * 浏览器半部入口。
 *
 * `inject` 是服务名（不是包名）：宿主按名字解析出 `ctx.theme` / `ctx.slots`。
 * 四层各自 `ctx.effect` 独立装卸，任何一层失败都不连累其余层。
 */

import { createSijiControls } from "./band";
import { installOptics } from "./optics";
import { getSeasonState, installSeason, subscribeSeason } from "./season";
import { installSeasonSurfaces } from "./surface";
import { installStyle } from "./styles";
import { installSidebar } from "./sidebar";
import { TOKEN_SOURCE, tokenTableFor } from "./tokens";
import type { ClientContext, Disposable } from "./types";

export const inject = ["slots", "theme"] as const;

/** 左下角 action 由 sidebar 声明，必须等声明就位再注册。 */
const SIDEBAR_FOOTER_ACTION = "sidebar.footer.action";
const CONTROLS_ID = "siji-controls";
const CONTROLS_ORDER = 40;

export function apply(ctx: ClientContext): void {
  // 1. 季节状态 + 令牌层：同一副骨架，按当前季重放一张色板。
  //    同一 source 再覆盖一次就是整层替换，只 publish 一次，避免换季时
  //    旧色板和新色板各触发一轮重绘。
  ctx.effect(() => {
    const uninstallSeason = installSeason();
    let tokens = ctx.theme.overrideTokens(TOKEN_SOURCE, tokenTableFor(getSeasonState().season));

    const unsubscribe = subscribeSeason(({ season }) => {
      tokens = ctx.theme.overrideTokens(TOKEN_SOURCE, tokenTableFor(season));
    });

    return () => {
      unsubscribe();
      tokens();
      uninstallSeason();
    };
  });

  // 2. 自持样式 + 光学叠层：随 entry 卸载一起摘掉。
  ctx.effect(() => {
    const removeStyle = installStyle();
    const removeOptics = installOptics();
    const removeSidebar = installSidebar();

    return () => {
      removeSidebar();
      removeOptics();
      removeStyle();
    };
  });

  // 3. 窗外天气与独立输入卡材质共用 GPU device / 帧循环，各持一张 vgpu 表面。
  //    拿不到 WebGPU 就安静退出，只保留 DOM 层。明暗切换时着色器要重取
  //    accent / darkness；reduced-motion 的静态帧也要重画，所以透传 theme/change。
  ctx.effect(() => installSeasonSurfaces((listener) => ctx.on("theme/change", listener)));

  // 4. 用户入口右侧的「四时」：继续使用可追加的 footer.action 槽，
  //    展开时预留右侧空间，56px 收起侧栏内上下排列。
  ctx.effect((): Disposable => {
    const Controls = createSijiControls({
      theme: ctx.theme,
      onThemeChange: (listener) => ctx.on("theme/change", listener),
    });
    try {
      return ctx.slots.inject(SIDEBAR_FOOTER_ACTION, () =>
        ctx.slots.register(
          { name: SIDEBAR_FOOTER_ACTION, id: CONTROLS_ID, order: CONTROLS_ORDER },
          Controls,
        ),
      );
    } catch (error) {
      console.warn("[siji] sidebar.footer.action 注册失败，仅保留令牌层：", error);
      return () => {};
    }
  });
}
