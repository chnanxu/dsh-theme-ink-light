/**
 * 用户入口旁的「四时」控件。
 *
 * 展开时在用户入口右侧，侧栏收成 56px 时上下排列；点开才出现季节与明暗。
 *
 * 菜单用 fixed 定位，因为侧栏本身可能 `overflow: hidden`；位置按触发按钮的
 * 实时 rect 计算，滚动、缩放窗口时跟随。键盘：↑/↓/Home/End 在选项间移动，
 * Esc 关闭并把焦点还给触发按钮，点外关闭。
 */

import * as React from "react";
import { installControlsPlacement } from "./controls-placement";
import {
  SEASONS,
  SEASON_ORDER,
  getSeasonState,
  setSeasonMode,
  subscribeSeason,
  type Season,
} from "./season";
import { THEME_OPTIONS, normalizeThemePreference, themePreferenceLabel } from "./theme";
import type { Disposable, ThemePreference, ThemeService } from "./types";

/* -------------------------------------------------------------------------- */
/* 宿主注入面                                                                  */
/* -------------------------------------------------------------------------- */

export interface ControlsFace {
  readonly theme: ThemeService;
  readonly onThemeChange: (listener: () => void) => Disposable;
}

/* -------------------------------------------------------------------------- */
/* 小图标                                                                      */
/* -------------------------------------------------------------------------- */

function SeasonPip({ season }: { season: Season }) {
  return (
    <span className="siji-band__pip" aria-hidden="true">
      {SEASONS[season].label}
    </span>
  );
}

function ThemeIcon({ id }: { id: ThemePreference }) {
  if (id === "light") {
    return (
      <svg
        viewBox="0 0 16 16"
        aria-hidden="true"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.25"
        strokeLinecap="round"
      >
        <circle cx="8" cy="8" r="3" />
        <path d="M8 1.5v1.6M8 12.9v1.6M1.5 8h1.6M12.9 8h1.6M3.4 3.4l1.1 1.1M11.5 11.5l1.1 1.1M12.6 3.4l-1.1 1.1M4.5 11.5l-1.1 1.1" />
      </svg>
    );
  }
  if (id === "dark") {
    return (
      <svg viewBox="0 0 16 16" aria-hidden="true" fill="none">
        <path d="M13.2 10.1A5.6 5.6 0 0 1 5.9 2.8 5.6 5.6 0 1 0 13.2 10.1Z" fill="currentColor" />
      </svg>
    );
  }
  return (
    <svg
      viewBox="0 0 16 16"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.25"
    >
      <circle cx="8" cy="8" r="5.4" />
      <path d="M8 2.6a5.4 5.4 0 0 1 0 10.8V2.6Z" fill="currentColor" stroke="none" />
    </svg>
  );
}

/* -------------------------------------------------------------------------- */
/* 组件                                                                        */
/* -------------------------------------------------------------------------- */

const MENU_MIN_WIDTH = 252;
const MENU_MAX_WIDTH = 280;

const SEASON_HINT: Record<Season, string> = {
  spring: "3–5 月",
  summer: "6–8 月",
  autumn: "9–11 月",
  winter: "12–2 月",
};

interface MenuAnchor {
  readonly left: number;
  readonly bottom: number;
  readonly width: number;
}

export function createSijiControls(face: ControlsFace) {
  return function SijiControls() {
    const [state, setState] = React.useState(() => getSeasonState());
    const [themePreference, setThemePreference] = React.useState<ThemePreference>(() =>
      normalizeThemePreference(face.theme.getTheme().preference),
    );
    const [open, setOpen] = React.useState(false);
    const [anchor, setAnchor] = React.useState<MenuAnchor | null>(null);
    const rootRef = React.useRef<HTMLDivElement | null>(null);
    const triggerRef = React.useRef<HTMLButtonElement | null>(null);
    const menuRef = React.useRef<HTMLDivElement | null>(null);

    React.useLayoutEffect(() => {
      const root = rootRef.current;
      return root ? installControlsPlacement(root) : undefined;
    }, []);

    React.useEffect(() => subscribeSeason(() => setState(getSeasonState())), []);

    React.useEffect(() => {
      const sync = () =>
        setThemePreference(normalizeThemePreference(face.theme.getTheme().preference));
      sync();
      return face.onThemeChange(sync);
    }, []);

    React.useLayoutEffect(() => {
      if (!open) {
        setAnchor(null);
        return;
      }
      const place = () => {
        const rect = triggerRef.current?.getBoundingClientRect();
        if (!rect) return;
        const width = Math.min(
          MENU_MAX_WIDTH,
          Math.max(MENU_MIN_WIDTH, rect.width + 224),
          Math.max(160, window.innerWidth - 16),
        );
        const left = Math.max(8, Math.min(rect.right - width, window.innerWidth - width - 8));
        setAnchor({
          left,
          bottom: Math.max(8, window.innerHeight - rect.top + 8),
          width,
        });
      };
      place();
      window.addEventListener("resize", place);
      window.addEventListener("scroll", place, true);
      return () => {
        window.removeEventListener("resize", place);
        window.removeEventListener("scroll", place, true);
      };
    }, [open]);

    React.useLayoutEffect(() => {
      if (!open) return;
      const menu = menuRef.current;
      if (!menu) return;
      // 侧栏和 composer 都可能 overflow: hidden / 自带层叠上下文。把菜单提升到
      // top layer，fixed 坐标才不会被祖先裁掉；拿不到 Popover API 时退回普通 fixed。
      menu.setAttribute("popover", "manual");
      if (typeof menu.showPopover === "function") {
        try {
          menu.showPopover();
        } catch {
          // 已经在 top layer 或被宿主禁用时，保持普通 fixed。
        }
      }
      return () => {
        if (typeof menu.hidePopover === "function" && menu.matches(":popover-open")) {
          try {
            menu.hidePopover();
          } catch {
            // 已经关闭。
          }
        }
      };
    }, [open]);

    React.useLayoutEffect(() => {
      if (!open || !anchor) return;
      const frame = window.requestAnimationFrame(() => {
        const current = menuRef.current?.querySelector<HTMLElement>(
          '[role="menuitemradio"][aria-checked="true"]',
        );
        (current ?? menuRef.current)?.focus();
      });
      return () => window.cancelAnimationFrame(frame);
    }, [open, anchor]);

    React.useEffect(() => {
      if (!open) return;
      const onPointerDown = (event: PointerEvent) => {
        if (rootRef.current?.contains(event.target as Node)) return;
        setOpen(false);
      };
      const onKeyDown = (event: KeyboardEvent) => {
        if (event.key !== "Escape") return;
        event.preventDefault();
        setOpen(false);
        triggerRef.current?.focus();
      };
      document.addEventListener("pointerdown", onPointerDown, true);
      document.addEventListener("keydown", onKeyDown);
      return () => {
        document.removeEventListener("pointerdown", onPointerDown, true);
        document.removeEventListener("keydown", onKeyDown);
      };
    }, [open]);

    const chooseSeason = (mode: "auto" | Season) => {
      setSeasonMode(mode);
      setOpen(false);
      triggerRef.current?.focus();
    };

    const chooseTheme = (next: ThemePreference) => {
      try {
        face.theme.setTheme(next);
        setThemePreference(next);
      } catch (error) {
        console.warn("[siji] 无法写入明暗偏好", error);
      }
      setOpen(false);
      triggerRef.current?.focus();
    };

    const onMenuKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
      if (
        event.key !== "ArrowDown" &&
        event.key !== "ArrowUp" &&
        event.key !== "Home" &&
        event.key !== "End"
      ) {
        return;
      }
      const items = Array.from(
        menuRef.current?.querySelectorAll<HTMLElement>('[role="menuitemradio"]:not([disabled])') ??
          [],
      );
      if (items.length === 0) return;
      const index = items.indexOf(document.activeElement as HTMLElement);
      let next: number;
      if (event.key === "Home") next = 0;
      else if (event.key === "End") next = items.length - 1;
      else if (event.key === "ArrowDown") next = index < 0 ? 0 : (index + 1) % items.length;
      else next = index <= 0 ? items.length - 1 : index - 1;
      event.preventDefault();
      items[next]?.focus();
    };

    const modeLabel = state.auto ? "跟随本地月份" : "已锁定";
    const activeTheme = themePreferenceLabel(themePreference);

    return (
      <div
        className="siji-band"
        data-siji-band
        data-season={state.season}
        data-mode={state.auto ? "auto" : "locked"}
        ref={rootRef}
      >
        <button
          type="button"
          className="siji-band__trigger"
          ref={triggerRef}
          aria-haspopup="menu"
          aria-expanded={open}
          aria-label={`四时：${state.meta.name}，${modeLabel}，明暗${activeTheme}`}
          title="四时 · 季节与明暗"
          onClick={() => setOpen((value) => !value)}
        >
          <SeasonPip season={state.season} />
        </button>

        {open ? (
          <div
            className="siji-band__menu"
            role="menu"
            aria-label="四时 · 季节与明暗"
            ref={menuRef}
            tabIndex={-1}
            style={
              anchor
                ? { left: anchor.left, bottom: anchor.bottom, width: anchor.width }
                : { visibility: "hidden" }
            }
            onKeyDown={onMenuKeyDown}
          >
            <div className="siji-band__menu-head">
              <span>四时</span>
              <span className="siji-band__menu-note">{modeLabel}</span>
            </div>

            <button
              type="button"
              role="menuitemradio"
              aria-checked={state.auto}
              className="siji-band__item"
              data-active={state.auto ? "true" : undefined}
              onClick={() => chooseSeason("auto")}
            >
              <span className="siji-band__mark" aria-hidden="true" />
              <span className="siji-band__item-main">
                <span className="siji-band__item-name">随四时</span>
                <span className="siji-band__item-en">Auto</span>
              </span>
              <span className="siji-band__item-hint">按本地月份</span>
            </button>

            {SEASON_ORDER.map((season) => {
              const meta = SEASONS[season];
              const active = !state.auto && state.season === season;
              return (
                <button
                  key={season}
                  type="button"
                  role="menuitemradio"
                  aria-checked={active}
                  className="siji-band__item"
                  data-active={active ? "true" : undefined}
                  onClick={() => chooseSeason(season)}
                >
                  <span className="siji-band__mark" aria-hidden="true" />
                  <span className="siji-band__item-main">
                    <span className="siji-band__item-name">
                      {meta.label} · {meta.name}
                    </span>
                    <span className="siji-band__item-en">{meta.english}</span>
                  </span>
                  <span className="siji-band__item-hint">{SEASON_HINT[season]}</span>
                </button>
              );
            })}

            <div className="siji-band__divider" role="separator" />

            <div className="siji-band__section" role="group" aria-label="明暗">
              <div className="siji-band__section-head">
                <span>明暗</span>
                <span className="siji-band__menu-note">{activeTheme}</span>
              </div>
              <div className="siji-band__themes">
                {THEME_OPTIONS.map((option) => (
                  <button
                    key={option.id}
                    type="button"
                    role="menuitemradio"
                    aria-checked={themePreference === option.id}
                    className="siji-band__theme"
                    title={option.hint}
                    onClick={() => chooseTheme(option.id)}
                  >
                    <ThemeIcon id={option.id} />
                    <span>{option.short}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="siji-band__foot">季节与明暗会记住</div>
          </div>
        ) : null}
      </div>
    );
  };
}
