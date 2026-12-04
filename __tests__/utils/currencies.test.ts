import {
  formatAmount,
  convert,
  symbolFor,
  isValidCode,
} from "../../src/utils/currencies";

describe("formatAmount", () => {
  it("целые — без копеек, с пробелами-разделителями", () => {
    expect(formatAmount(1250, "BYN")).toBe("1 250 Б");
    expect(formatAmount(-1250, "RUB")).toBe("-1 250 ₽");
  });
  it("дробные — две копейки через запятую", () => {
    expect(formatAmount(12.5, "USD")).toBe("12,50 $");
    expect(formatAmount(-0.01, "EUR")).toBe("-0,01 €");
  });
});

describe("convert", () => {
  const rates = { byn: 1, usd: 3.0, rub: 0.0333 }; // 1 USD = 3 BYN, 1 RUB ≈ 0.033 BYN

  it("BYN → USD", () => {
    expect(convert(30, "BYN", "USD", rates)).toBeCloseTo(10);
  });
  it("USD → RUB через кросс-курс", () => {
    expect(convert(1, "USD", "RUB", rates)).toBeCloseTo(90.09, 1);
  });
  it("одинаковая валюта — без изменений, даже без курсов", () => {
    expect(convert(5, "USD", "USD", {})).toBe(5);
  });
  it("нет курса — ошибка", () => {
    expect(() => convert(5, "USD", "GBP", rates)).toThrow();
  });
});

describe("символы и коды", () => {
  it("symbolFor и isValidCode", () => {
    expect(symbolFor("BYN")).toBe("Б");
    expect(symbolFor("XYZ")).toBe("XYZ");
    expect(isValidCode("USD")).toBe(true);
    expect(isValidCode("usd")).toBe(false);
  });
});
