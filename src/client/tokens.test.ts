import { describe, expect, test } from "bun:test";

import { SEASON_ORDER, type Season } from "./season";
import {
  COMPOSER_SKINS,
  SEASON_SKINS,
  TOKENS,
  TOKEN_SOURCE,
  seasonAccent,
  tokenTableFor,
} from "./tokens";

/** WCAG 相对亮度；只处理 `#RRGGBB`，其它写法（rgba）由调用方跳过。 */
function luminance(hex: string): number | null {
  const match = /^#([0-9a-f]{6})$/i.exec(hex);
  if (match === null) return null;

  const value = Number.parseInt(match[1] ?? "", 16);
  const channels = [(value >> 16) & 0xff, (value >> 8) & 0xff, value & 0xff].map((channel) => {
    const c = channel / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });

  const [r, g, b] = channels as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(foreground: string, background: string): number | null {
  const a = luminance(foreground);
  const b = luminance(background);
  if (a === null || b === null) return null;

  const [light, dark] = a > b ? [a, b] : [b, a];
  return (light + 0.05) / (dark + 0.05);
}

function alphaOf(color: string): number | null {
  const match = /^rgba\([^)]*?,\s*([\d.]+)\)$/.exec(color);
  return match === null ? null : Number.parseFloat(match[1] ?? "");
}

function channels(hex: string): [number, number, number] {
  const value = Number.parseInt(hex.slice(1), 16);
  return [(value >> 16) & 0xff, (value >> 8) & 0xff, value & 0xff];
}

/** noUncheckedIndexedAccess 下按名字取令牌；缺键直接判定失败，而不是静默当 undefined。 */
function tokenFor(season: Season, name: string) {
  const pair = tokenTableFor(season)[name as keyof ReturnType<typeof tokenTableFor>];
  if (!pair) throw new Error(`缺少令牌 ${name}（${season}）`);
  return pair;
}

const REQUIRED = [
  "--dsw-alias-bg-base",
  "--dsw-alias-bg-layer-1",
  "--dsw-alias-bg-layer-2",
  "--dsw-alias-bg-layer-3",
  "--dsw-alias-label-primary",
  "--dsw-alias-label-secondary",
  "--dsw-alias-label-tertiary",
  "--dsw-alias-brand-primary",
  "--dsw-alias-state-success-primary",
  "--dsw-alias-state-warn-primary",
  "--dsw-alias-state-error-primary",
  "--dsw-alias-state-idle-primary",
  "--dsw-specific-sidebar-fill",
  "--dsw-specific-input-major",
  "--dsw-specific-bubble",
  "--dsw-alias-markdown-code-block",
  "--dsw-alias-scrollbar-hover-l2",
  "--dsw-shadow-lv3",
  "--dsw-alias-button-info-fill",
  "--dsw-alias-button-info-hover",
  "--dsw-alias-label-on-color",
  "--dsw-alias-link",
  "--dsw-alias-card-fill",
  "--dsw-alias-state-business-primary",
  "--dsw-specific-selector",
  "--dsw-menu-surface-fill",
  "--dsw-specific-sidebar-tint",
  "--dsw-specific-sidebar-wash-top",
] as const;

describe("令牌表", () => {
  test("source 是稳定的标识串", () => {
    expect(TOKEN_SOURCE).toBe("siji");
  });

  test("默认表就是春，且四张季表键集合一致", () => {
    expect(TOKENS).toEqual(tokenTableFor("spring"));
    const keys = Object.keys(TOKENS);
    expect(keys.length).toBeGreaterThanOrEqual(REQUIRED.length);
    for (const season of SEASON_ORDER) {
      expect(Object.keys(tokenTableFor(season))).toEqual(keys);
    }
  });

  test("全部是 CSS 自定义属性名", () => {
    for (const name of Object.keys(TOKENS)) {
      expect(name.startsWith("--")).toBe(true);
      expect(name).not.toMatch(/\s/);
    }
  });

  test("每个季节都覆盖核心语义层", () => {
    for (const season of SEASON_ORDER) {
      const table = tokenTableFor(season);
      for (const required of REQUIRED) {
        expect({ season, required, present: required in table }).toEqual({
          season,
          required,
          present: true,
        });
      }
    }
  });

  test("明暗成对，且都不是空串", () => {
    for (const season of SEASON_ORDER) {
      for (const [name, pair] of Object.entries(tokenTableFor(season))) {
        expect({ season, name, light: pair.light.length > 0, dark: pair.dark.length > 0 }).toEqual({
          season,
          name,
          light: true,
          dark: true,
        });
      }
    }
  });
});

describe("四季的身份", () => {
  test("每季的纸色与品牌色都不同", () => {
    const bases = SEASON_ORDER.map((season) => tokenFor(season, "--dsw-alias-bg-base").light);
    const brands = SEASON_ORDER.map(
      (season) => tokenFor(season, "--dsw-alias-brand-primary").light,
    );
    expect(new Set(bases).size).toBe(4);
    expect(new Set(brands).size).toBe(4);
  });

  test("状态色跨季保持语义一致，不随季节漂移", () => {
    for (const name of [
      "--dsw-alias-state-success-primary",
      "--dsw-alias-state-warn-primary",
      "--dsw-alias-state-error-primary",
      "--dsw-alias-state-idle-primary",
    ] as const) {
      const reference = tokenFor("spring", name);
      for (const season of SEASON_ORDER) {
        expect({ season, pair: tokenFor(season, name) }).toEqual({ season, pair: reference });
      }
    }
  });

  test("seasonAccent 与当季品牌色同源", () => {
    for (const season of SEASON_ORDER) {
      const brand = channels(tokenFor(season, "--dsw-alias-brand-primary").light);
      const accent = seasonAccent(season, false);
      expect(accent.map((value) => Math.round(value * 255))).toEqual(brand);
      for (const value of accent) {
        expect(value).toBeGreaterThanOrEqual(0);
        expect(value).toBeLessThanOrEqual(1);
      }
    }
  });
});

describe("描边规则", () => {
  // 宿主的 border-l* 是 alpha 色，且 --dsw-elevation-stroke-color 会复用
  // border-l3/l4 画 0.5px 发丝线。一旦换成不透明色，整页会被实心线网格化。
  test("四季节的 border-l1..l4 都是低透明度 rgba，且层级递增", () => {
    for (const season of SEASON_ORDER) {
      for (const scheme of ["light", "dark"] as const) {
        const alphas = [1, 2, 3, 4].map((level) => {
          const value = tokenFor(season, `--dsw-alias-border-l${level}`)[scheme];
          const alpha = alphaOf(value);
          expect({ season, scheme, level, value, isRgba: alpha !== null }).toEqual({
            season,
            scheme,
            level,
            value,
            isRgba: true,
          });
          expect(alpha ?? 1).toBeLessThanOrEqual(0.2);
          return alpha ?? 0;
        });
        for (let index = 1; index < alphas.length; index += 1) {
          expect((alphas[index] ?? 0) > (alphas[index - 1] ?? 0)).toBe(true);
        }
      }
    }
  });
});

describe("对比度", () => {
  for (const season of SEASON_ORDER) {
    for (const scheme of ["light", "dark"] as const) {
      test(`${season}/${scheme}：正文 AAA，次要/三级文字与品牌色 AA`, () => {
        const base = tokenFor(season, "--dsw-alias-bg-base")[scheme];
        const cases: [string, number][] = [
          ["--dsw-alias-label-primary", 7],
          ["--dsw-alias-label-secondary", 4.5],
          ["--dsw-alias-label-tertiary", 4.5],
          ["--dsw-alias-brand-primary", 4.5],
        ];
        for (const [name, minimum] of cases) {
          const ratio = contrast(tokenFor(season, name)[scheme], base);
          expect({ name, ratio: ratio !== null && ratio >= minimum, minimum }).toEqual({
            name,
            ratio: true,
            minimum,
          });
        }
      });
      test(`${season}/${scheme}：输入卡轮廓与占位文字可辨`, () => {
        const card = COMPOSER_SKINS[season][scheme];
        expect(contrast(card.edge, card.fill)).toBeGreaterThanOrEqual(3);
        expect(contrast(SEASON_SKINS[season][scheme].secondary, card.fill)).toBeGreaterThanOrEqual(
          4.5,
        );
        expect(contrast(SEASON_SKINS[season][scheme].text, card.fill)).toBeGreaterThanOrEqual(7);
        expect(contrast(SEASON_SKINS[season][scheme].brand, card.fill)).toBeGreaterThanOrEqual(3);
      });
      test(`${season}/${scheme}：实际发送按钮上的箭头达到 AA`, () => {
        const background = tokenFor(season, "--dsw-alias-brand-primary")[scheme];
        const foreground = tokenFor(season, "--dsw-alias-label-on-color")[scheme];
        expect(contrast(foreground, background)).toBeGreaterThanOrEqual(4.5);
      });
      test(`${season}/${scheme}：侧栏控件与当前会话保留文字和焦点对比度`, () => {
        const skin = SEASON_SKINS[season][scheme];
        for (const background of [skin.layer1, skin.layer2, skin.active]) {
          expect(contrast(skin.text, background)).toBeGreaterThanOrEqual(7);
          expect(contrast(skin.secondary, background)).toBeGreaterThanOrEqual(4.5);
          expect(contrast(skin.brand, background)).toBeGreaterThanOrEqual(3);
        }
      });
    }
  }
});
