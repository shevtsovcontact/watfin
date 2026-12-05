import { getRates } from "./rates";
import { convert } from "../utils/currencies";
import { getDb } from "./connection";

export type RatesOrNull = Record<string, number> | null;

/** Кэш курсов; null — кэша нет (не сети, не первый запуск). */
export async function getRatesOrNull(): Promise<RatesOrNull> {
  return (await getRates())?.rates ?? null;
}

/**
 * Одна сумма в целевую валюту.
 * Валюта совпала, target не задан или курсов нет — возвращаем как есть.
 * Это деградация, а не ошибка: статистика должна показаться всегда.
 */
export function convertValue(
  amount: number,
  currency: string | null,
  target: string | null | undefined,
  rates: RatesOrNull
): number {
  if (target == null || !currency || currency === target) return amount;
  if (!rates) return amount;
  try {
    return convert(amount, currency, target, rates);
  } catch {
    return amount;
  }
}

/** Есть ли счета в валюте, отличной от `target`. Если нет — конвертация не нужна. */
export async function needsConversion(target: string): Promise<boolean> {
  const db = await getDb();
  const row = await db.getFirstAsync<{ n: number }>(
    "SELECT COUNT(*) AS n FROM accounts WHERE currency != ?",
    [target]
  );
  return (row?.n ?? 0) > 0;
}

/** Как convertValue, но возвращает null, если конвертация невозможна. */
export function tryConvertValue(
  amount: number,
  currency: string | null,
  target: string | null | undefined,
  rates: RatesOrNull
): number | null {
  if (target == null || !currency || currency === target) return amount;
  if (!rates) return null;
  try {
    return convert(amount, currency, target, rates);
  } catch {
    return null;
  }
}
