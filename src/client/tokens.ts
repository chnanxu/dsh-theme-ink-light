/**
 * 令牌层：四色锚派生的整套明暗语义。
 *
 * 锚色　#F9F7F7 纸白　#DBE2EF 雾蓝　#3F72AF 钢蓝　#112D4E 深海
 *
 * 两条从宿主实现里读出来的规矩，这里必须遵守，否则界面会「对比太强」：
 *
 * 1. 描边一律用低透明度 `rgba()`，不要用不透明色值。宿主的 border-l1..l4 是
 *    `rgba(0, 0, 0, 0.04/0.1/0.12/0.16)`，而且 `--dsw-elevation-stroke-color`
 *    会复用 border-l3/l4 去画 0.5px 的发丝线——一旦换成不透明色，发丝线立刻
 *    变成实心深线，整页被网格化。
 * 2. 亮色主题里宿主的 bg-layer-1..3 本来是同一个颜色，层级靠描边与投影区分。
 *    这里可以给一点点填充差，但要小到看不出来「色块」。
 */

import type { TokenPair, TokenTable } from "./types";

/** 覆盖层的 source；同一 source 重复调用会整层替换，便于热更新。 */
export const TOKEN_SOURCE = "ink-light";

const pair = (light: string, dark: string): TokenPair => ({ light, dark });

/** 描边透明度阶梯：从「几乎看不见」到「需要时才看得见」。 */
const hairline = (alpha: number) =>
  pair(`rgba(17, 45, 78, ${alpha})`, `rgba(219, 226, 239, ${alpha})`);

export const TOKENS = {
  /* 画布与层级 */
  "--dsw-alias-bg-base": pair("#F9F7F7", "#0E2237"),
  "--dsw-alias-bg-layer-1": pair("#FBFAFA", "#14314A"),
  "--dsw-alias-bg-layer-2": pair("#F3F5F9", "#18395A"),
  "--dsw-alias-bg-layer-3": pair("#E9EDF4", "#1D4268"),
  "--dsw-alias-bg-overlay": pair("rgba(17, 45, 78, 0.24)", "rgba(5, 14, 24, 0.58)"),

  /* 描边：全部是 alpha，跟着 0.5px 发丝线一起淡 */
  "--dsw-alias-border-l1": hairline(0.05),
  "--dsw-alias-border-l2": hairline(0.08),
  "--dsw-alias-border-l3": hairline(0.11),
  "--dsw-alias-border-l4": hairline(0.16),

  /* 文字三档：最深一档也不用 #112D4E 原值，留一点空气感 */
  "--dsw-alias-label-primary": pair("#1F3042", "#E4ECF6"),
  "--dsw-alias-label-secondary": pair("#5C6E85", "#93A7BF"),
  "--dsw-alias-label-tertiary": pair("#7C8CA0", "#7183A0"),

  /* 唯一彩色签名 */
  "--dsw-alias-brand-primary": pair("#3F72AF", "#7BA6DE"),

  /* 状态：与钢蓝同明度，避免红绿跳出色阶 */
  "--dsw-alias-state-success-primary": pair("#2F7A62", "#63AB8F"),
  "--dsw-alias-state-warn-primary": pair("#A9762A", "#D3A052"),
  "--dsw-alias-state-error-primary": pair("#B03A3A", "#DE7A72"),
  "--dsw-alias-state-idle-primary": pair("#8E9AAB", "#6B7B91"),

  /* 结构面：跟画布同一族，冷底配冷灰才不会显脏 */
  "--dsw-specific-sidebar-fill": pair("#F1F3F8", "#0B1E30"),
  "--dsw-specific-sidebar-nav-item-active": pair("#E4EAF5", "#17364F"),
  "--dsw-specific-sidebar-nav-item-active-accent": pair("#3F72AF", "#7BA6DE"),
  "--dsw-specific-menu": pair("#FDFDFE", "#14314A"),
  "--dsw-specific-input-major": pair("#FDFDFE", "#14314A"),
  "--dsw-specific-bubble": pair("#E6ECF7", "#1A3F5F"),

  /* 代码与内联块：宿主默认是中性灰，放在蓝底上会发灰 */
  "--dsw-alias-markdown-code-block": pair("#F2F4F9", "#10263B"),
  "--dsw-alias-markdown-inline-code": pair("#EEF1F7", "#1A3A57"),

  /* 滚动条：默认 neutral-200 是纯灰 */
  "--dsw-alias-scrollbar-bg-l1": pair("#D8DEE9", "#24425F"),
  "--dsw-alias-scrollbar-bg-l2": pair("#D8DEE9", "#24425F"),
  "--dsw-alias-scrollbar-hover-l1": pair("#C3CCDB", "#33577A"),
  "--dsw-alias-scrollbar-hover-l2": pair("#C3CCDB", "#33577A"),

  /* 投影：改蓝墨色，alpha 压在 0.05 上下；宿主原值是纯黑，蓝底上会发脏 */
  "--dsw-shadow-lv1": pair("0 2px 4px 0 rgba(17, 45, 78, 0.05)", "0 2px 6px 0 rgba(0, 0, 0, 0.24)"),
  "--dsw-shadow-lv1-blur": pair(
    "0 4px 12px 0 rgba(17, 45, 78, 0.03)",
    "0 6px 18px 0 rgba(0, 0, 0, 0.18)",
  ),
  "--dsw-shadow-lv2": pair(
    "0 4px 12px 0 rgba(17, 45, 78, 0.04), 0 2px 8px 0 rgba(17, 45, 78, 0.05)",
    "0 6px 18px 0 rgba(0, 0, 0, 0.28), 0 2px 8px 0 rgba(0, 0, 0, 0.22)",
  ),
  "--dsw-shadow-lv3": pair(
    "0 12px 32px 0 rgba(17, 45, 78, 0.08), 0 4px 12px 0 rgba(17, 45, 78, 0.05)",
    "0 18px 44px 0 rgba(0, 0, 0, 0.36), 0 6px 16px 0 rgba(0, 0, 0, 0.24)",
  ),
} satisfies TokenTable;
