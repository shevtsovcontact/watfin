import { buildMonthRange, monthKeyOf } from "../../src/utils/dateRange";

describe("monthKeyOf", () => {
  it("формирует 'YYYY-MM' с ведущим нулём", () => {
    expect(monthKeyOf(new Date(2026, 0, 15))).toBe("2026-01");
    expect(monthKeyOf(new Date(2026, 11, 31))).toBe("2026-12");
  });

  it("не зависит от UTC-сдвига (берёт локальные компоненты)", () => {
    expect(monthKeyOf(new Date(2026, 0, 1, 0, 30))).toBe("2026-01");
  });
});

describe("buildMonthRange", () => {
  it("возвращает 6 месяцев, заканчивая указанным", () => {
    expect(buildMonthRange(6, "2026-05")).toEqual([
      "2025-12",
      "2026-01",
      "2026-02",
      "2026-03",
      "2026-04",
      "2026-05",
    ]);
  });

  it("корректно переходит через границу года", () => {
    expect(buildMonthRange(3, "2026-02")).toEqual([
      "2025-12",
      "2026-01",
      "2026-02",
    ]);
  });

  it("один месяц — только конец", () => {
    expect(buildMonthRange(1, "2026-03")).toEqual(["2026-03"]);
  });

  it("12 месяцев не теряет и не дублирует", () => {
    const r = buildMonthRange(12, "2026-12");
    expect(r).toHaveLength(12);
    expect(r[0]).toBe("2026-01");
    expect(r[11]).toBe("2026-12");
    expect(new Set(r).size).toBe(12);
  });
});
