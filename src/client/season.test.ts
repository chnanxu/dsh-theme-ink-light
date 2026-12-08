import { describe, expect, test } from "bun:test";

import { SEASONS, isSeason, parseSeasonMode, resolveSeason, seasonForMonth } from "./season";

describe("季节状态", () => {
  test("月份映射是气象季，不是节气", () => {
    const expected = {
      1: "winter",
      2: "winter",
      3: "spring",
      4: "spring",
      5: "spring",
      6: "summer",
      7: "summer",
      8: "summer",
      9: "autumn",
      10: "autumn",
      11: "autumn",
      12: "winter",
    } as const;
    for (const [month, season] of Object.entries(expected)) {
      expect({ month, season: seasonForMonth(Number(month)) }).toEqual({
        month,
        season,
      });
    }
  });

  test("越界月份会归一化，而不是抛错", () => {
    expect(seasonForMonth(13)).toBe("winter");
    expect(seasonForMonth(0)).toBe("winter");
    expect(seasonForMonth(15)).toBe("spring");
  });

  test("auto 看月份，锁定值原样返回", () => {
    expect(resolveSeason("auto", new Date(2026, 3, 1))).toBe("spring");
    expect(resolveSeason("auto", new Date(2026, 6, 1))).toBe("summer");
    expect(resolveSeason("winter", new Date(2026, 6, 1))).toBe("winter");
  });

  test("解析只接受 auto 与四季键，其它一律回 auto", () => {
    expect(parseSeasonMode("auto")).toBe("auto");
    expect(parseSeasonMode("autumn")).toBe("autumn");
    expect(parseSeasonMode("Autumn")).toBe("auto");
    expect(parseSeasonMode(null)).toBe("auto");
    expect(parseSeasonMode("")).toBe("auto");
  });

  test("四季都有完整文案与三个月", () => {
    for (const season of ["spring", "summer", "autumn", "winter"] as const) {
      expect(isSeason(season)).toBe(true);
      const meta = SEASONS[season];
      expect(meta.label.length).toBe(1);
      expect(meta.name.length).toBeGreaterThan(1);
      expect(meta.months.length).toBe(3);
    }
  });
});
