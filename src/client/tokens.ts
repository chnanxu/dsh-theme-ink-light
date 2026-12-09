/**
 * 令牌层：一副骨架，八种气候。
 *
 * 四季不是四套皮肤：背景、层级、文字、描边、圆角、阴影的结构完全一致，
 * 只换纸的色温、墨的色相与强调色的温度。因此每个季节只需要一张十列的
 * 小色板，其余令牌由它推导，避免八套手写表互相漂移。
 *
 * 两条从宿主实现里读出来的规矩，必须遵守：
 *
 * 1. 描边一律用低透明度 `rgba()`。宿主的 border-l1..l4 是
 *    `rgba(0, 0, 0, 0.04/0.1/0.12/0.16)`，且 `--dsw-elevation-stroke-color` 会复用
 *    border-l3/l4 去画 0.5px 发丝线——换成不透明色，发丝线立刻变成实心深线。
 * 2. 状态色（成功/警告/错误/空闲）不随季节变化，避免「错误色在秋天变成橙色」
 *    这类语义灾难。
 */

import type { Season } from "./season";
import type { TokenPair, TokenTable } from "./types";

/** 覆盖层的 source；同一 source 重复调用会整层替换，便于换季热更新。 */
export const TOKEN_SOURCE = "siji";

const pair = (light: string, dark: string): TokenPair => ({ light, dark });
const shared = (value: string): TokenPair => pair(value, value);

/** 宿主的控件不都引用 brand/base；补齐它们实际消费的语义别名。 */
const SURFACE_ALIASES = {
  "--dsw-alias-bg-module-platform": "--dsw-alias-bg-layer-2",
  "--dsw-alias-bg-multi-select": "--dsw-specific-sidebar-nav-item-active",
  "--dsw-alias-border-selected": "--dsw-alias-label-tertiary",
  "--dsw-alias-brand-text": "--dsw-alias-brand-primary",
  "--dsw-alias-brand-primary-new-colorprimary-new-color": "--dsw-alias-brand-primary",
  "--dsw-alias-button-elevated-fill": "--dsw-alias-bg-layer-1",
  "--dsw-alias-button-floating-fill": "--dsw-alias-bg-layer-1",
  "--dsw-alias-button-floating-hover": "--dsw-alias-bg-layer-2",
  "--dsw-alias-button-ghost-active-border": "--dsw-alias-label-tertiary",
  "--dsw-alias-button-ghost-active-fill": "--dsw-specific-sidebar-nav-item-active",
  "--dsw-alias-button-ghost-active-hover": "--dsw-alias-bg-layer-3",
  "--dsw-alias-button-primary-dimmed": "--dsw-alias-bg-layer-3",
  "--dsw-alias-button-primary-fill": "--dsw-alias-brand-primary",
  "--dsw-alias-button-info-fill": "--dsw-alias-brand-primary",
  "--dsw-alias-card-fill": "--dsw-alias-bg-layer-1",
  "--dsw-alias-card-fill-hover": "--dsw-alias-bg-layer-2",
  "--dsw-alias-interactive-bg-hover-solid": "--dsw-alias-bg-layer-2",
  "--dsw-alias-label-caption": "--dsw-alias-label-tertiary",
  "--dsw-alias-label-primary-bluish": "--dsw-alias-label-primary",
  "--dsw-alias-label-primary-dimmed": "--dsw-alias-label-primary",
  "--dsw-alias-menu-icon": "--dsw-alias-label-secondary",
  "--dsw-alias-link": "--dsw-alias-brand-primary",
  "--dsw-alias-state-business-primary": "--dsw-alias-brand-primary",
  "--dsw-alias-state-business-tertiary": "--dsw-specific-sidebar-nav-item-active",
  "--dsw-alias-trajectory-accent": "--dsw-alias-brand-primary",
  "--dsw-alias-markdown-citation": "--dsw-alias-bg-layer-2",
  "--dsw-alias-markdown-code-block-banner": "--dsw-alias-markdown-code-block",
  "--dsw-alias-markdown-code-segment-selected": "--dsw-alias-bg-layer-1",
  "--dsw-alias-markdown-code-segment-unselected": "--dsw-alias-bg-layer-2",
  "--dsw-alias-markdown-placeholder": "--dsw-alias-bg-layer-2",
  "--dsw-alias-markdown-tag": "--dsw-alias-bg-layer-2",
  "--dsw-alias-menu-group-header-fill": "--dsw-alias-bg-layer-1",
  "--dsw-specific-selector": "--dsw-alias-bg-layer-2",
  "--dsw-specific-tip": "--dsw-alias-bg-layer-2",
  "--dsw-specific-login-input": "--dsw-alias-bg-layer-1",
  "--dsw-specific-bubble-highlight": "--dsw-specific-sidebar-nav-item-active",
  "--dsw-specific-sidebar-right-flash": "--dsw-alias-brand-primary",
} as const;

const CONTROL_TOKENS: TokenTable = Object.fromEntries(
  Object.entries(SURFACE_ALIASES).map(([name, target]) => [name, shared(`var(${target})`)]),
);

interface Skin {
  readonly base: string;
  readonly layer1: string;
  readonly layer2: string;
  readonly layer3: string;
  readonly text: string;
  readonly secondary: string;
  readonly tertiary: string;
  readonly brand: string;
  readonly active: string;
  readonly input: string;
  readonly bubble: string;
}

interface SeasonSkin {
  readonly light: Skin;
  readonly dark: Skin;
}

const SPRING: SeasonSkin = {
  light: {
    base: "#F4F3EC",
    layer1: "#FBFAF4",
    layer2: "#ECEDE2",
    layer3: "#E3E5D6",
    text: "#1C221E",
    secondary: "#596157",
    tertiary: "#646D62",
    brand: "#4F7355",
    active: "#DCE6D2",
    input: "#FBFAF4",
    bubble: "#E8EBDE",
  },
  dark: {
    base: "#0F1411",
    layer1: "#151B16",
    layer2: "#1B231C",
    layer3: "#222D24",
    text: "#E7ECE4",
    secondary: "#A3ADA0",
    tertiary: "#7C877D",
    brand: "#9DBB86",
    active: "#243226",
    input: "#151B16",
    bubble: "#1E2720",
  },
};

const SUMMER: SeasonSkin = {
  light: {
    base: "#F2F4F2",
    layer1: "#FAFCF9",
    layer2: "#E7EDE9",
    layer3: "#DAE4DE",
    text: "#1B2825",
    secondary: "#526860",
    tertiary: "#566E64",
    brand: "#2F6B6E",
    active: "#D9E6E1",
    input: "#FAFCF9",
    bubble: "#E3ECE7",
  },
  dark: {
    base: "#0C141C",
    layer1: "#131E26",
    layer2: "#1B2932",
    layer3: "#23333E",
    text: "#E7EEF1",
    secondary: "#A0B2BC",
    tertiary: "#7C8F99",
    brand: "#6FA9A0",
    active: "#1C302D",
    input: "#131E26",
    bubble: "#1B2B32",
  },
};

const AUTUMN: SeasonSkin = {
  light: {
    base: "#F2EDE1",
    layer1: "#F9F5EA",
    layer2: "#E8E0CF",
    layer3: "#DFD5C2",
    text: "#221C16",
    secondary: "#61584C",
    tertiary: "#6C6254",
    brand: "#96562F",
    active: "#EAD9C8",
    input: "#F9F5EA",
    bubble: "#E7DDCB",
  },
  dark: {
    base: "#12100D",
    layer1: "#191612",
    layer2: "#211C16",
    layer3: "#2A241C",
    text: "#EDE7DC",
    secondary: "#ADA294",
    tertiary: "#857B6E",
    brand: "#C98A4B",
    active: "#2E2419",
    input: "#191612",
    bubble: "#251F18",
  },
};

const WINTER: SeasonSkin = {
  light: {
    base: "#F5F6F3",
    layer1: "#FBFCF9",
    layer2: "#E9EDEC",
    layer3: "#E0E5E4",
    text: "#1A2026",
    secondary: "#59636B",
    tertiary: "#646E76",
    brand: "#4C6B85",
    active: "#DCE6EC",
    input: "#FBFCF9",
    bubble: "#E7ECEB",
  },
  dark: {
    base: "#0B1015",
    layer1: "#111820",
    layer2: "#172129",
    layer3: "#1E2A33",
    text: "#E8EEF2",
    secondary: "#9FAEB8",
    tertiary: "#76838C",
    brand: "#8FAEC4",
    active: "#1C2B35",
    input: "#111820",
    bubble: "#1A242C",
  },
};

export const SEASON_SKINS: Record<Season, SeasonSkin> = {
  spring: SPRING,
  summer: SUMMER,
  autumn: AUTUMN,
  winter: WINTER,
};

export const COMPOSER_SKINS = {
  spring: {
    light: { fill: "#F9FBF7", edge: "#7A897C", opacity: 0.66 },
    dark: { fill: "#1E2B23", edge: "#718775", opacity: 0.72 },
  },
  summer: {
    light: { fill: "#F5F9FB", edge: "#768A97", opacity: 0.6 },
    dark: { fill: "#1C2C3A", edge: "#6F899E", opacity: 0.68 },
  },
  autumn: {
    light: { fill: "#FBF5E9", edge: "#958166", opacity: 0.7 },
    dark: { fill: "#2B231B", edge: "#96816A", opacity: 0.76 },
  },
  winter: {
    light: { fill: "#F8FBFC", edge: "#7D8F9D", opacity: 0.6 },
    dark: { fill: "#1D2B37", edge: "#7892A5", opacity: 0.7 },
  },
} as const;

function channels(hex: string): [number, number, number] {
  const value = Number.parseInt(hex.slice(1), 16);
  return [(value >> 16) & 0xff, (value >> 8) & 0xff, value & 0xff];
}

/** 把季节墨色压成 alpha 色，避免滚动条/遮罩各自硬编码中性灰。 */
function inked(hex: string, alpha: number): string {
  const [r, g, b] = channels(hex);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export function composerGlassFill(season: Season, dark: boolean): string {
  const skin = COMPOSER_SKINS[season][dark ? "dark" : "light"];
  return inked(skin.fill, skin.opacity);
}

/** 生产样式与封面共用，避免预览单独维护一套玻璃颜色或明暗参数。 */
export function composerPropertiesFor(season: Season, dark: boolean): Record<string, string> {
  const scheme = dark ? "dark" : "light";
  const skin = COMPOSER_SKINS[season][scheme];
  return {
    "--siji-composer-fill": skin.fill,
    "--siji-composer-glass": composerGlassFill(season, dark),
    "--siji-composer-edge": skin.edge,
    "--siji-composer-focus": SEASON_SKINS[season][scheme].brand,
    "--siji-composer-blur": dark ? "20px" : "18px",
    "--siji-composer-saturate": dark ? "1.16" : "1.12",
  };
}

/** 侧栏与预览共用同一组材质参数；控件几何仍由 DSH 管理。 */
export function sidebarPropertiesFor(season: Season, dark: boolean): Record<string, string> {
  const skin = SEASON_SKINS[season][dark ? "dark" : "light"];
  return {
    "--siji-sidebar-ground": `color-mix(in srgb, ${skin.layer2} ${dark ? 48 : 72}%, ${skin.base})`,
    "--siji-sidebar-wash": inked(skin.brand, dark ? 0.09 : 0.08),
    "--siji-sidebar-sheen": dark ? "rgba(255, 255, 255, 0.025)" : "rgba(255, 255, 255, 0.36)",
    "--siji-sidebar-rule": inked(skin.text, dark ? 0.09 : 0.08),
    "--siji-sidebar-button-fill": skin.layer1,
    "--siji-sidebar-button-hover": skin.layer3,
    "--siji-sidebar-button-edge": inked(skin.brand, dark ? 0.26 : 0.18),
    "--siji-sidebar-selected-edge": inked(skin.brand, dark ? 0.34 : 0.24),
    "--siji-sidebar-button-shadow": dark
      ? "0 2px 6px -3px rgba(0, 0, 0, 0.3)"
      : "0 2px 6px -3px rgba(0, 0, 0, 0.12)",
    "--siji-sidebar-hover": inked(skin.brand, dark ? 0.09 : 0.06),
    "--siji-sidebar-selected-hover": `color-mix(in srgb, ${skin.active} 90%, ${skin.brand})`,
    "--siji-sidebar-account-fill": inked(skin.layer1, dark ? 0.45 : 0.48),
  };
}

/** 中性描边：亮色用黑、暗色用白，透明度逐档递增。 */
const hairline = (alpha: number) =>
  pair(`rgba(0, 0, 0, ${alpha})`, `rgba(255, 255, 255, ${alpha})`);

/** 状态色是语义信号，不随季节走。 */
const STATE = {
  success: pair("#2F7A62", "#63AB8F"),
  warn: pair("#A9762A", "#D3A052"),
  error: pair("#B23B3B", "#DE7A72"),
  idle: pair("#8E9099", "#6E7079"),
} as const;

/** 投影保持中性黑；季节不靠彩色阴影表达。 */
const SHADOW = {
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
} as const;

function tokenTable(skin: SeasonSkin): TokenTable {
  const light = skin.light;
  const dark = skin.dark;

  return {
    /* 画布与层级：纸的色温 */
    "--dsw-alias-bg-base": pair(light.base, dark.base),
    "--dsw-alias-bg-layer-1": pair(light.layer1, dark.layer1),
    "--dsw-alias-bg-layer-2": pair(light.layer2, dark.layer2),
    "--dsw-alias-bg-layer-3": pair(light.layer3, dark.layer3),
    // overlay 是浮层的底板，不是遮罩；不能拿黑色 alpha 代替。
    "--dsw-alias-bg-overlay": pair(light.layer3, dark.layer3),

    /* 描边：全部是 alpha，跟着 0.5px 发丝线一起淡 */
    "--dsw-alias-border-l1": hairline(0.05),
    "--dsw-alias-border-l2": hairline(0.08),
    "--dsw-alias-border-l3": hairline(0.11),
    "--dsw-alias-border-l4": hairline(0.16),

    /* 文字三档：墨的近黑/近白，全部达到 AA 以上 */
    "--dsw-alias-label-primary": pair(light.text, dark.text),
    "--dsw-alias-label-secondary": pair(light.secondary, dark.secondary),
    "--dsw-alias-label-tertiary": pair(light.tertiary, dark.tertiary),

    /* 品牌：唯一允许大面积使用的彩色 */
    "--dsw-alias-brand-primary": pair(light.brand, dark.brand),
    "--dsw-alias-brand-primary-invert": pair(light.text, dark.text),
    "--dsw-alias-label-primary-foreground": pair(light.layer1, dark.base),
    "--dsw-alias-label-primary-inverted": pair(light.layer1, dark.base),
    "--dsw-alias-label-on-color": pair(light.layer1, dark.base),
    "--dsw-alias-button-contrast-fill": pair(light.secondary, dark.text),
    "--dsw-alias-button-primary-hover": pair(
      `color-mix(in srgb, ${light.brand} 86%, ${light.text})`,
      `color-mix(in srgb, ${dark.brand} 86%, ${dark.text})`,
    ),
    "--dsw-alias-button-info-hover": shared("var(--dsw-alias-button-primary-hover)"),
    "--dsw-alias-interactive-bg-hover": pair(inked(light.text, 0.05), inked(dark.text, 0.07)),
    "--dsw-alias-interactive-bg-active": pair(inked(light.brand, 0.12), inked(dark.brand, 0.16)),
    "--dsw-alias-interactive-bg-hover-accent": pair(
      inked(light.brand, 0.09),
      inked(dark.brand, 0.12),
    ),
    "--dsw-alias-bg-skeleton": pair(inked(light.text, 0.04), inked(dark.text, 0.08)),

    /* 状态色：语义信号，跨季不变 */
    "--dsw-alias-state-success-primary": STATE.success,
    "--dsw-alias-state-warn-primary": STATE.warn,
    "--dsw-alias-state-error-primary": STATE.error,
    "--dsw-alias-state-idle-primary": STATE.idle,

    /* 结构面：同骨架，不同纸色 */
    "--dsw-specific-sidebar-fill": pair(light.layer2, dark.base),
    "--dsw-specific-sidebar-nav-item-active": pair(light.active, dark.active),
    "--dsw-specific-sidebar-nav-item-active-accent": pair(light.active, dark.active),
    "--dsw-specific-menu": pair(light.layer1, dark.layer2),
    "--dsw-specific-input-major": pair(light.input, dark.input),
    "--dsw-specific-bubble": pair(light.bubble, dark.bubble),
    "--dsw-menu-surface-fill": pair(inked(light.layer1, 0.92), inked(dark.layer2, 0.92)),

    /* macOS 侧栏原本叠着蓝紫 wash；按季着色，保持薄玻璃但减少壁纸串色。 */
    "--dsw-specific-sidebar-tint": pair(inked(light.layer2, 0.94), inked(dark.base, 0.94)),
    "--dsw-specific-sidebar-wash-top": pair(inked(light.brand, 0.03), inked(dark.brand, 0.03)),
    "--dsw-specific-sidebar-wash-top-clear": pair(inked(light.brand, 0), inked(dark.brand, 0)),
    "--dsw-specific-sidebar-wash-bottom": pair(inked(light.brand, 0.02), inked(dark.brand, 0.02)),
    "--dsw-specific-sidebar-wash-bottom-clear": pair(inked(light.brand, 0), inked(dark.brand, 0)),
    "--dsw-specific-sidebar-glass-fill": pair(inked(light.layer1, 0.72), inked(dark.layer2, 0.72)),
    "--dsw-specific-sidebar-glass-hover": pair(inked(light.layer3, 0.78), inked(dark.layer3, 0.78)),
    "--dsw-specific-sidebar-glass-collapsed-fill": shared("transparent"),
    "--dsw-specific-sidebar-glass-collapsed-hover": shared("var(--dsw-alias-interactive-bg-hover)"),

    /* 代码块：纸的二层与三层，不引入第三种色相 */
    "--dsw-alias-markdown-code-block": pair(light.layer2, dark.layer1),
    "--dsw-alias-markdown-inline-code": pair(light.layer3, dark.layer3),

    /* 滚动条：墨色压到低透明度 */
    "--dsw-alias-scrollbar-bg-l1": pair(inked(light.text, 0.22), inked(dark.text, 0.28)),
    "--dsw-alias-scrollbar-bg-l2": pair(inked(light.text, 0.22), inked(dark.text, 0.28)),
    "--dsw-alias-scrollbar-hover-l1": pair(inked(light.text, 0.34), inked(dark.text, 0.42)),
    "--dsw-alias-scrollbar-hover-l2": pair(inked(light.text, 0.34), inked(dark.text, 0.42)),

    ...CONTROL_TOKENS,
    ...SHADOW,
  };
}

/** 当前季节的完整令牌表；index.ts 在换季时重放一次。 */
export function tokenTableFor(season: Season): TokenTable {
  return tokenTable(SEASON_SKINS[season]);
}

/** 兼容旧测试/旧引用的默认表：春。 */
export const TOKENS = tokenTableFor("spring");

/** 输入框着色器要的当季品牌色；用 sRGB 0..1 三元组，避免运行时解析 CSS 颜色。 */
export function seasonAccent(season: Season, dark: boolean): [number, number, number] {
  const [r, g, b] = channels(SEASON_SKINS[season][dark ? "dark" : "light"].brand);
  return [r / 255, g / 255, b / 255];
}
