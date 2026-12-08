/**
 * DSH 浏览器插件的最小运行时契约。
 *
 * 这些类型不是从宿主包导出的——DSH 的功能包之间不共享运行时类型，
 * 客户端插件只能在 `window.__ModuleLoader__` 的工厂里拿到一个 `require`。
 * 因此这里按 `@deepseek-ai/dsh-client-ui-theme` 与 slots 文档的公开行为，
 * 反向声明用得到的那一小片接口；字段多于插件实际使用，多余部分不写。
 */

/** `overrideTokens` 只接受明暗成对的值，裸字符串会抛 TypeError。 */
export interface TokenPair {
  readonly light: string;
  readonly dark: string;
}

/** 令牌名必须是宿主已经声明的 CSS 自定义属性。 */
export type TokenName = `--${string}`;

export type TokenTable = Readonly<Record<TokenName, TokenPair>>;

import type { ReactElement } from "react";

/** 清理函数：`ctx.effect` 的返回值。 */
export type Disposable = () => void;

export type ThemePreference = "light" | "dark" | "system";

export interface ThemeSnapshot {
  /** 当前偏好；实际生效的明暗还要看系统。 */
  readonly preference: ThemePreference;
}

export interface ThemeService {
  /** 注册一层令牌覆盖；同 source 再次调用会整层替换。 */
  overrideTokens(source: string, tokens: TokenTable): Disposable;
  /** 宿主当前明暗偏好。 */
  getTheme(): ThemeSnapshot;
  /** 写入宿主设置作用域，刷新后仍然保留。 */
  setTheme(id: ThemePreference): void;
}

export interface SlotRegistration {
  /** 槽位名，必须与 `inject` 的键一致。 */
  readonly name: string;
  readonly id: string;
  readonly order?: number;
  readonly label?: string;
}

/** 槽位组件不收 `ctx`，只能靠 props 与 hooks 拿数据。 */
export type SlotComponent = () => ReactElement | null;

export interface SlotsService {
  register(registration: SlotRegistration, component: SlotComponent): Disposable;
  /** 槽位由别的 entry 声明，必须等声明就位再注册。 */
  inject(key: string, callback: () => Disposable): Disposable;
}

export interface ClientContext {
  /** 效果随 entry 生命周期装卸；返回值负责清理。 */
  effect(effect: () => void | Disposable): Disposable;
  on(event: string, listener: (...args: unknown[]) => void): Disposable;
  readonly theme: ThemeService;
  readonly slots: SlotsService;
}
