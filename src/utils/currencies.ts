export type CurrencyCode =
  | "BYN"
  | "RUB"
  | "USD"
  | "EUR"
  | "KZT"
  | "UAH"
  | "GBP"
  | "JPY";

export const CURRENCIES: {
  code: CurrencyCode;
  symbol: string;
  label: string;
}[] = [
  { code: "BYN", symbol: "Б", label: "Белорусский рубль" },
  { code: "RUB", symbol: "₽", label: "Российский рубль" },
  { code: "USD", symbol: "$", label: "Доллар США" },
  { code: "EUR", symbol: "€", label: "Евро" },
  { code: "KZT", symbol: "₸", label: "Тенге" },
  { code: "UAH", symbol: "₴", label: "Гривна" },
  { code: "GBP", symbol: "£", label: "Фунт стерлингов" },
  { code: "JPY", symbol: "¥", label: "Иена" },
];

export const SYMBOLS: Record<CurrencyCode, string> = Object.fromEntries(
  CURRENCIES.map((c) => [c.code, c.symbol])
) as Record<CurrencyCode, string>;

export function symbolFor(code: string): string {
  return (SYMBOLS as Record<string, string>)[code] ?? code;
}

export function isValidCode(v: string): v is CurrencyCode {
  return CURRENCIES.some((c) => c.code === v);
}

export function formatAmount(amount: number, code: string): string {
  const sign = amount < 0 ? "-" : "";
  const abs = Math.abs(amount);
  const hasCents = Math.round(abs * 100) % 100 !== 0;
  const fixed = hasCents ? abs.toFixed(2) : abs.toFixed(0);
  const [int, dec] = fixed.split(".");
  const grouped = int.replace(/\B(?=(\d{3})+(?!\d))/g, " ");
  return `${sign}${grouped}${dec ? "," + dec : ""} ${symbolFor(code)}`;
}

/**
 * Конвертация по курсам с базой BYN: rates[код_валюты] = сколько BYN стоит 1 единица.
 * Ключи курса — строчные (usd, rub...), как отдаёт currency-api.
 * Если курса нет — бросает: вызывающий код покажет тост через humanError.
 */
export function convert(
  amount: number,
  from: string,
  to: string,
  rates: Record<string, number>
): number {
  if (from === to) return amount;
  const f = rates[from.toLowerCase()];
  const t = rates[to.toLowerCase()];
  if (!f || !t) throw new Error(`Нет курса для конвертации ${from} → ${to}`);
  return amount * (f / t);
}

/** Обратный маппинг: символ → код (для переноса старой настройки). */
export function codeForSymbol(symbol: string): string | null {
  const found = CURRENCIES.find((c) => c.symbol === symbol);
  return found ? found.code : null;
}
