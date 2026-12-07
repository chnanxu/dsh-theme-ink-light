/**
 * 浏览器半部入口。
 *
 * `inject` 是服务名（不是包名）：宿主按名字解析出 `ctx.theme` / `ctx.slots`。
 * 三层各自 `ctx.effect` 独立装卸，任何一层失败都不连累其余两层。
 */

import { InkBand } from "./band";
import { installOptics } from "./optics";
import { installComposerSurface } from "./surface";
import { installStyle } from "./styles";
import { TOKENS, TOKEN_SOURCE } from "./tokens";
import type { ClientContext, Disposable } from "./types";

export const inject = ["slots", "theme"] as const;

/** composer.dock 由 conversation.composer.bar 声明，必须等声明就位再注册。 */
const COMPOSER_DOCK = "conversation.composer.dock";
const BAND_ID = "ink-light-band";
const BAND_ORDER = 50;

export function apply(ctx: ClientContext): void {
  // 1. 令牌层：明暗成对，跟随系统切换，不需要额外监听。
  ctx.effect(() => ctx.theme.overrideTokens(TOKEN_SOURCE, TOKENS));

  // 2. 自持样式 + 光学叠层：随 entry 卸载一起摘掉。
  ctx.effect(() => {
    const removeStyle = installStyle();
    const removeOptics = installOptics();

    return () => {
      removeOptics();
      removeStyle();
    };
  });

  // 3. 输入框光学层：拿不到 WebGPU 就安静退出，只保留 DOM 层。
  ctx.effect(() => installComposerSurface());

  // 4. 自检条：注册失败只降级，不把主题层一起拖下水。
  ctx.effect((): Disposable => {
    try {
      return ctx.slots.inject(COMPOSER_DOCK, () =>
        ctx.slots.register({ name: COMPOSER_DOCK, id: BAND_ID, order: BAND_ORDER }, InkBand),
      );
    } catch (error) {
      console.warn("[ink-light] composer.dock 注册失败，仅保留令牌层：", error);
      return () => {};
    }
  });
}
