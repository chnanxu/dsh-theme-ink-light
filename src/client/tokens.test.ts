import { describe, expect, test } from "bun:test";

import { TOKENS, TOKEN_SOURCE } from "./tokens";

const pairs = Object.entries(TOKENS);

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
      expect({ name, hasLight: typeof pair.light === "string" && pair.light.length > 0 }).toEqual({
        name,
        hasLight: true,
      });
      expect({ name, hasDark: typeof pair.dark === "string" && pair.dark.length > 0 }).toEqual({
        name,
        hasDark: true,
      });
    }
  });

  test("覆盖三层结构面：别名层、侧栏面、输入面", () => {
    const names = new Set(Object.keys(TOKENS));
    for (const required of [
      "--dsw-alias-bg-base",
      "--dsw-alias-brand-primary",
      "--dsw-alias-label-primary",
      "--dsw-specific-sidebar-fill",
      "--dsw-specific-input-major",
    ]) {
      expect({ required, present: names.has(required) }).toEqual({ required, present: true });
    }
  });
});
