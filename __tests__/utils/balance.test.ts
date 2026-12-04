import { convert } from "../../src/utils/currencies";

describe("сводный баланс: сценарии конвертации", () => {
  const rates = { byn: 1, usd: 3, eur: 3.5, rub: 0.0333 };

  it("счёт в валюте отображения входит как есть", () => {
    expect(convert(100, "BYN", "BYN", rates)).toBe(100);
  });
  it("USD-счёт пересчитывается в BYN", () => {
    expect(convert(50, "USD", "BYN", rates)).toBeCloseTo(150);
  });
  it("отсутствие курса даёт ошибку → строка уходит в incomplete", () => {
    expect(() => convert(50, "JPY", "BYN", rates)).toThrow();
  });
});
