/**
 * 明暗偏好：宿主的 `theme` 服务只认 `light` / `dark` / `system`。
 *
 * 这里只做三件事：把任意字符串收敛成合法偏好、提供菜单文案、提供循环顺序。
 * 真正的写入口仍然是 `ctx.theme.setTheme()`，它会把偏好写进宿主的设置作用域，
 * 所以刷新页面后仍然是用户上次选的明暗。
 */

import type { ThemePreference } from "./types";

export interface ThemeOption {
  readonly id: ThemePreference;
  readonly label: string;
  /** 胶囊菜单里的短标签。 */
  readonly short: string;
  readonly hint: string;
}

export const THEME_OPTIONS: readonly ThemeOption[] = [
  { id: "light", label: "亮色", short: "亮", hint: "纸白" },
  { id: "dark", label: "暗色", short: "暗", hint: "墨夜" },
  { id: "system", label: "跟随系统", short: "自动", hint: "随系统" },
];

export function normalizeThemePreference(value: string | null | undefined): ThemePreference {
  return value === "light" || value === "dark" || value === "system" ? value : "system";
}

export function themePreferenceLabel(value: ThemePreference): string {
  return THEME_OPTIONS.find((option) => option.id === value)?.label ?? "跟随系统";
}
