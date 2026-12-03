import {
  advanceDate,
  parseLocalDate,
  toLocalYmd,
  todayYmd,
} from "../../src/utils/dates";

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

describe("advanceDate — daily", () => {
  it("+1 день", () => {
    expect(advanceDate("2026-03-15", "daily", 1)).toBe("2026-03-16");
  });

  it("+3 дня через границу месяца", () => {
    expect(advanceDate("2026-01-30", "daily", 3)).toBe("2026-02-02");
  });

  it("+1 день через границу года", () => {
    expect(advanceDate("2025-12-31", "daily", 1)).toBe("2026-01-01");
  });

  it("високосный 29 февраля", () => {
    expect(advanceDate("2024-02-28", "daily", 1)).toBe("2024-02-29");
  });
});

describe("advanceDate — weekly", () => {
  it("+1 неделя", () => {
    expect(advanceDate("2026-03-15", "weekly", 1)).toBe("2026-03-22");
  });

  it("+2 недели", () => {
    expect(advanceDate("2026-03-15", "weekly", 2)).toBe("2026-03-29");
  });

  it("через границу месяца и года", () => {
    expect(advanceDate("2025-12-25", "weekly", 2)).toBe("2026-01-08");
  });
});

describe("advanceDate — monthly (короткие месяцы)", () => {
  it("обычный переход", () => {
    expect(advanceDate("2026-01-15", "monthly", 1)).toBe("2026-02-15");
  });

  it("31 января → 28 февраля (невисокосный)", () => {
    expect(advanceDate("2026-01-31", "monthly", 1)).toBe("2026-02-28");
  });

  it("31 января → 29 февраля (високосный)", () => {
    expect(advanceDate("2024-01-31", "monthly", 1)).toBe("2024-02-29");
  });

  it("31 марта → 30 апреля", () => {
    expect(advanceDate("2026-03-31", "monthly", 1)).toBe("2026-04-30");
  });

  it("31 декабря → 31 января (через год)", () => {
    expect(advanceDate("2025-12-31", "monthly", 1)).toBe("2026-01-31");
  });

  it("+2 месяца", () => {
    expect(advanceDate("2026-01-15", "monthly", 2)).toBe("2026-03-15");
  });

  it("+12 месяцев = +1 год", () => {
    expect(advanceDate("2026-03-15", "monthly", 12)).toBe("2027-03-15");
  });

  it("29 февраля 2024 + 1 месяц → 29 марта 2024", () => {
    expect(advanceDate("2024-02-29", "monthly", 1)).toBe("2024-03-29");
  });
});

describe("advanceDate — yearly", () => {
  it("обычный переход", () => {
    expect(advanceDate("2026-03-15", "yearly", 1)).toBe("2027-03-15");
  });

  it("29 февраля 2024 → 28 февраля 2025 (невисокосный)", () => {
    expect(advanceDate("2024-02-29", "yearly", 1)).toBe("2025-02-28");
  });

  it("29 февраля 2024 + 4 года → 29 февраля 2028", () => {
    expect(advanceDate("2024-02-29", "yearly", 4)).toBe("2028-02-29");
  });

  it("+2 года", () => {
    expect(advanceDate("2026-06-01", "yearly", 2)).toBe("2028-06-01");
  });
});

describe("advanceDate — anchorDay (сохраняет число месяца)", () => {
  it("31 янв → 28 фев → 31 мар (anchor=31)", () => {
    const feb = advanceDate("2026-01-31", "monthly", 1, 31);
    expect(feb).toBe("2026-02-28");
    const mar = advanceDate(feb, "monthly", 1, 31);
    expect(mar).toBe("2026-03-31");
  });

  it("31 мар → 30 апр → 31 мая (anchor=31)", () => {
    const apr = advanceDate("2026-03-31", "monthly", 1, 31);
    expect(apr).toBe("2026-04-30");
    const may = advanceDate(apr, "monthly", 1, 31);
    expect(may).toBe("2026-05-31");
  });

  it("без anchor — классическое поведение (клампится навсегда)", () => {
    const feb = advanceDate("2026-01-31", "monthly", 1);
    expect(feb).toBe("2026-02-28");
    const mar = advanceDate(feb, "monthly", 1);
    expect(mar).toBe("2026-03-28");
  });

  it("12 × monthly(1) с anchor=31 проходит все короткие месяцы", () => {
    let cur = "2026-01-31";
    const seen: string[] = [];
    for (let i = 0; i < 12; i++) {
      cur = advanceDate(cur, "monthly", 1, 31);
      seen.push(cur);
    }
    expect(seen[0]).toBe("2026-02-28");
    expect(seen[1]).toBe("2026-03-31");
    expect(seen[2]).toBe("2026-04-30");
    expect(seen[3]).toBe("2026-05-31");
    expect(seen[11]).toBe("2027-01-31");
  });

  it("yearly: 29 фев 2024 → 28 фев 2025 → … → 29 фев 2028 (anchor=29)", () => {
    const y25 = advanceDate("2024-02-29", "yearly", 1, 29);
    expect(y25).toBe("2025-02-28");
    const y26 = advanceDate(y25, "yearly", 1, 29);
    expect(y26).toBe("2026-02-28");
    const y27 = advanceDate(y26, "yearly", 1, 29);
    expect(y27).toBe("2027-02-28");
    const y28 = advanceDate(y27, "yearly", 1, 29);
    expect(y28).toBe("2028-02-29");
  });
});
