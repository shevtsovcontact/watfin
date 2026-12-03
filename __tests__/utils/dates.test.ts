import { parseLocalDate, toLocalYmd, todayYmd } from "../../src/utils/dates";

describe("parseLocalDate / toLocalYmd", () => {
  it("round-trip без сдвига", () => {
    expect(toLocalYmd(parseLocalDate("2026-03-15"))).toBe("2026-03-15");
  });

  it("полночь локально, а не UTC", () => {
    const d = parseLocalDate("2026-01-01");
    expect(d.getFullYear()).toBe(2026);
    expect(d.getMonth()).toBe(0);
    expect(d.getDate()).toBe(1);
    expect(d.getHours()).toBe(0);
  });

  it("корректно форматирует однозначные день/месяц", () => {
    expect(toLocalYmd(new Date(2026, 0, 5))).toBe("2026-01-05");
  });

  it("29 февраля високосного года", () => {
    expect(toLocalYmd(parseLocalDate("2024-02-29"))).toBe("2024-02-29");
  });
});

describe("todayYmd", () => {
  it("возвращает валидный YMD", () => {
    expect(todayYmd()).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
});
