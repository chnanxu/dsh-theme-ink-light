import { describe, expect, test } from "bun:test";

import { TOKENS, TOKEN_SOURCE } from "./tokens";

const pairs = Object.entries(TOKENS);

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

describe("令牌表", () => {
  test("source 是稳定的标识串", () => {
    expect(TOKEN_SOURCE).toBe("ink-light");
  });

  test("全部是 CSS 自定义属性名", () => {
    for (const [name] of pairs) {
      expect(name.startsWith("--")).toBe(true);
      expect(name).not.toMatch(/\s/);
    }
  });

  test("明暗成对，且都不是空串", () => {
    for (const [name, pair] of pairs) {
      expect({ name, hasLight: pair.light.length > 0, hasDark: pair.dark.length > 0 }).toEqual({
        name,
        hasLight: true,
        hasDark: true,
      });
    }
  });

  test("覆盖四色锚推导出的全部语义层", () => {
    const names = new Set(Object.keys(TOKENS));
    for (const required of [
      "--dsw-alias-bg-base",
      "--dsw-alias-brand-primary",
      "--dsw-alias-label-primary",
      "--dsw-alias-state-success-primary",
      "--dsw-specific-sidebar-fill",
      "--dsw-specific-input-major",
      "--dsw-alias-markdown-code-block",
      "--dsw-alias-scrollbar-hover-l2",
      "--dsw-shadow-lv3",
    ]) {
      expect({ required, present: names.has(required) }).toEqual({ required, present: true });
    }
  });
});

describe("描边规则", () => {
  // 宿主的 border-l* 是 alpha 色，且 --dsw-elevation-stroke-color 会复用
  // border-l3/l4 画 0.5px 发丝线。一旦换成不透明色，整页会被实心线网格化。
  test("border-l1..l4 必须是低透明度 rgba", () => {
    for (const level of [1, 2, 3, 4]) {
      const pair = TOKENS[`--dsw-alias-border-l${level}` as keyof typeof TOKENS];
      expect(pair).toBeDefined();
      for (const value of [pair.light, pair.dark]) {
        const alpha = alphaOf(value);
        expect({ value, isRgba: alpha !== null }).toEqual({ value, isRgba: true });
        expect({ value, faded: (alpha ?? 1) <= 0.2 }).toEqual({ value, faded: true });
      }
    }
  });

  test("层级越深透明度越大", () => {
    const alphas = [1, 2, 3, 4].map(
      (level) => alphaOf(TOKENS[`--dsw-alias-border-l${level}` as keyof typeof TOKENS].light) ?? 0,
    );
    for (let index = 1; index < alphas.length; index += 1) {
      expect((alphas[index] ?? 0) > (alphas[index - 1] ?? 0)).toBe(true);
    }
  });
});

describe("对比度", () => {
  const backgrounds = ["light", "dark"] as const;

  for (const scheme of backgrounds) {
    test(`${scheme}：正文达 AAA，次要文字达 AA`, () => {
      const base = TOKENS["--dsw-alias-bg-base"][scheme];
      const primary = TOKENS["--dsw-alias-label-primary"][scheme];
      const secondary = TOKENS["--dsw-alias-label-secondary"][scheme];

      const primaryRatio = contrast(primary, base);
      const secondaryRatio = contrast(secondary, base);

      expect(primaryRatio).not.toBeNull();
      expect(primaryRatio ?? 0).toBeGreaterThanOrEqual(7);
      expect(secondaryRatio ?? 0).toBeGreaterThanOrEqual(4.5);
    });

    test(`${scheme}：品牌色在底色上可读`, () => {
      const ratio = contrast(
        TOKENS["--dsw-alias-brand-primary"][scheme],
        TOKENS["--dsw-alias-bg-base"][scheme],
      );
      expect(ratio ?? 0).toBeGreaterThanOrEqual(4.5);
    });
  }
});

describe("配色的分工", () => {
  /** 色相饱和度：max-min 通道差，超过这个值就不算「中性」了。 */
  function chroma(hex: string): number | null {
    const match = /^#([0-9a-f]{6})$/i.exec(hex);
    if (match === null) return null;
    const value = Number.parseInt(match[1] ?? "", 16);
    const channels = [(value >> 16) & 0xff, (value >> 8) & 0xff, value & 0xff];
    return Math.max(...channels) - Math.min(...channels);
  }

  // 骨架必须是黑白：底色、层级、结构面、文字、代码块、滚动条都不许带色相。
  const neutral = [
    "--dsw-alias-bg-base",
    "--dsw-alias-bg-layer-1",
    "--dsw-alias-bg-layer-2",
    "--dsw-alias-bg-layer-3",
    "--dsw-alias-label-primary",
    "--dsw-alias-label-secondary",
    "--dsw-alias-label-tertiary",
    "--dsw-specific-sidebar-fill",
    "--dsw-specific-menu",
    "--dsw-specific-input-major",
    "--dsw-specific-bubble",
    "--dsw-alias-markdown-code-block",
    "--dsw-alias-markdown-inline-code",
    "--dsw-alias-scrollbar-bg-l1",
    "--dsw-alias-scrollbar-hover-l1",
  ] as const;

  test("骨架面全部是中性色（通道差 ≤ 6）", () => {
    for (const name of neutral) {
      const token = TOKENS[name];
      for (const value of [token.light, token.dark]) {
        const value2 = chroma(value);
        expect({ name, value, neutral: value2 !== null && value2 <= 6 }).toEqual({
          name,
          value,
          neutral: true,
        });
      }
    }
  });

  test("主题色只出现在信号位上", () => {
    const tinted = pairs
      .filter(([, token]) => [token.light, token.dark].some((value) => (chroma(value) ?? 0) > 6))
      .map(([name]) => name);

    for (const name of tinted) {
      expect(/brand-primary|state-|nav-item-active|bg-overlay/.test(name)).toBe(true);
    }
  });
});
