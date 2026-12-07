/**
 * 令牌层：中性黑白骨架 + 四色锚只做信号。
 *
 * 分工：
 *   #FFFFFF / #0D0D0F　画布与层级（纯中性，不带色相）
 *   #DBE2EF　　　　　　选中与浅衬底（雾蓝只在「被选中」这一件事上出现）
 *   #3F72AF　　　　　　品牌主色（按钮、链接、焦点环）
 *   #112D4E　　　　　　暗色选中面与按下态（深海只在暗色里出现）
 *
 * 两条从宿主实现里读出来的规矩，必须遵守，否则界面会「对比太强」：
 *
 * 1. 描边一律用低透明度 `rgba()`。宿主的 border-l1..l4 是
 *    `rgba(0, 0, 0, 0.04/0.1/0.12/0.16)`，且 `--dsw-elevation-stroke-color` 会复用
 *    border-l3/l4 去画 0.5px 发丝线——换成不透明色，发丝线立刻变成实心深线。
 * 2. 亮色下宿主的 bg-layer-1..3 本来同色，层级靠描边与投影区分；这里只给
 *    小到看不出「色块」的填充差。
 */

import type { TokenPair, TokenTable } from "./types";

/** 覆盖层的 source；同一 source 重复调用会整层替换，便于热更新。 */
export const TOKEN_SOURCE = "ink-light";

const pair = (light: string, dark: string): TokenPair => ({ light, dark });

/** 中性描边：亮色用黑、暗色用白，透明度逐档递增。 */
const hairline = (alpha: number) =>
  pair(`rgba(0, 0, 0, ${alpha})`, `rgba(255, 255, 255, ${alpha})`);

export const TOKENS = {
  /* 画布与层级：纯中性，不带任何色偏 */
  "--dsw-alias-bg-base": pair("#FFFFFF", "#0D0D0F"),
  "--dsw-alias-bg-layer-1": pair("#FFFFFF", "#141416"),
  "--dsw-alias-bg-layer-2": pair("#F7F7F8", "#191A1D"),
  "--dsw-alias-bg-layer-3": pair("#EFEFF1", "#202126"),
  "--dsw-alias-bg-overlay": pair("rgba(0, 0, 0, 0.20)", "rgba(0, 0, 0, 0.56)"),

  /* 描边：全部是 alpha，跟着 0.5px 发丝线一起淡 */
  "--dsw-alias-border-l1": hairline(0.05),
  "--dsw-alias-border-l2": hairline(0.08),
  "--dsw-alias-border-l3": hairline(0.11),
  "--dsw-alias-border-l4": hairline(0.16),

  /* 文字三档：中性近黑 / 近白，不用深海，也不带蓝 */
  "--dsw-alias-label-primary": pair("#17181A", "#EDEDEF"),
  "--dsw-alias-label-secondary": pair("#5C5D5F", "#A1A1A3"),
  "--dsw-alias-label-tertiary": pair("#8A8A8D", "#7A7A7E"),

  /* 品牌：唯一允许大面积使用的彩色 */
  "--dsw-alias-brand-primary": pair("#3F72AF", "#7BA6DE"),

  /* 状态色：语义信号，饱和度压在能分辨但不抢眼的程度 */
  "--dsw-alias-state-success-primary": pair("#2F7A62", "#63AB8F"),
  "--dsw-alias-state-warn-primary": pair("#A9762A", "#D3A052"),
  "--dsw-alias-state-error-primary": pair("#B23B3B", "#DE7A72"),
  "--dsw-alias-state-idle-primary": pair("#8E9099", "#6E7079"),

  /* 结构面：中性面，只有「选中」一项借雾蓝 */
  "--dsw-specific-sidebar-fill": pair("#F7F7F8", "#101012"),
  "--dsw-specific-sidebar-nav-item-active": pair("#DBE2EF", "#112D4E"),
  "--dsw-specific-sidebar-nav-item-active-accent": pair("#3F72AF", "#7BA6DE"),
  "--dsw-specific-menu": pair("#FFFFFF", "#16171A"),
  "--dsw-specific-input-major": pair("#FFFFFF", "#16171A"),
  "--dsw-specific-bubble": pair("#F1F3F7", "#1C1D21"),

  /* 代码块：中性灰，不参与配色 */
  "--dsw-alias-markdown-code-block": pair("#F5F6F8", "#16171A"),
  "--dsw-alias-markdown-inline-code": pair("#F1F2F4", "#1E1F23"),

  /* 滚动条：中性灰 */
  "--dsw-alias-scrollbar-bg-l1": pair("#D8D8DA", "#3A3A3E"),
  "--dsw-alias-scrollbar-bg-l2": pair("#D8D8DA", "#3A3A3E"),
  "--dsw-alias-scrollbar-hover-l1": pair("#C4C4C7", "#48484C"),
  "--dsw-alias-scrollbar-hover-l2": pair("#C4C4C7", "#48484C"),

  /* 投影：中性黑，暗色下压得比宿主轻一点 */
  "--dsw-shadow-lv1": pair("0 2px 4px 0 rgba(0, 0, 0, 0.05)", "0 2px 6px 0 rgba(0, 0, 0, 0.24)"),
  "--dsw-shadow-lv1-blur": pair(
    "0 4px 12px 0 rgba(0, 0, 0, 0.03)",
    "0 6px 18px 0 rgba(0, 0, 0, 0.18)",
  ),
  "--dsw-shadow-lv2": pair(
    "0 4px 12px 0 rgba(0, 0, 0, 0.04), 0 2px 8px 0 rgba(0, 0, 0, 0.05)",
    "0 6px 18px 0 rgba(0, 0, 0, 0.28), 0 2px 8px 0 rgba(0, 0, 0, 0.22)",
  ),
  "--dsw-shadow-lv3": pair(
    "0 12px 32px 0 rgba(0, 0, 0, 0.08), 0 4px 12px 0 rgba(0, 0, 0, 0.05)",
    "0 18px 44px 0 rgba(0, 0, 0, 0.36), 0 6px 16px 0 rgba(0, 0, 0, 0.24)",
  ),
} satisfies TokenTable;
