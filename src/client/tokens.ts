/**
 * 令牌层：B+A 方向下的 23 对明暗别名。
 *
 * 只覆盖宿主已声明的 `--dsw-alias-*` 与 `--dsw-specific-*`；
 * 宿主用变量而不是字面量消费这些值，所以换色不改结构，也不会碰类名。
 * 每个令牌都必须成对给出，否则 `overrideTokens` 直接抛错。
 */

import type { TokenPair, TokenTable } from "./types";

/** 覆盖层的 source；同一 source 重复调用会整层替换，便于热更新。 */
export const TOKEN_SOURCE = "ink-light";

const pair = (light: string, dark: string): TokenPair => ({ light, dark });

export const TOKENS = {
  /* 画布与层级：暖中性哑光底 */
  "--dsw-alias-bg-base": pair("#F5F3EF", "#0C0B0D"),
  "--dsw-alias-bg-layer-1": pair("#FBFAF7", "#131215"),
  "--dsw-alias-bg-layer-2": pair("#F0EDE7", "#191A1E"),
  "--dsw-alias-bg-layer-3": pair("#E7E3DA", "#202127"),
  "--dsw-alias-bg-overlay": pair("rgba(20, 18, 16, 0.36)", "rgba(8, 7, 10, 0.62)"),

  /* 描边：层级主要由 1px 发丝线承担 */
  "--dsw-alias-border-l1": pair("#E4DFD5", "#26262C"),
  "--dsw-alias-border-l2": pair("#D5CEC0", "#32333A"),
  "--dsw-alias-border-l3": pair("#C4BBA9", "#42444C"),
  "--dsw-alias-border-l4": pair("#A9A08D", "#565965"),

  /* 文字三档：17 / 14 / 12 靠颜色分层，不靠字号膨胀 */
  "--dsw-alias-label-primary": pair("#1A1815", "#F2F0EC"),
  "--dsw-alias-label-secondary": pair("#5F5A52", "#A7A5A0"),
  "--dsw-alias-label-tertiary": pair("#8A8378", "#75747A"),

  /* 唯一冷光签名 */
  "--dsw-alias-brand-primary": pair("#4C55C8", "#94A4FF"),

  /* 状态 */
  "--dsw-alias-state-success-primary": pair("#3E6B3A", "#7FB183"),
  "--dsw-alias-state-warn-primary": pair("#8A5F14", "#E0AE52"),
  "--dsw-alias-state-error-primary": pair("#A6362E", "#E8736A"),
  "--dsw-alias-state-idle-primary": pair("#8A8378", "#75747A"),

  /* 结构面：让侧栏/菜单/输入槽跟画布同一族，不然暖底配冷灰会显脏 */
  "--dsw-specific-sidebar-fill": pair("#EFEBE4", "#111013"),
  "--dsw-specific-sidebar-nav-item-active": pair("#E7E3DA", "#1D1E23"),
  "--dsw-specific-sidebar-nav-item-active-accent": pair("#4C55C8", "#94A4FF"),
  "--dsw-specific-menu": pair("#FBFAF7", "#1A1B20"),
  "--dsw-specific-input-major": pair("#FBFAF7", "#16171B"),
  "--dsw-specific-bubble": pair("#EDE9E1", "#1E1F25"),
} satisfies TokenTable;
