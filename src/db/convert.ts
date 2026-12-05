import { getRates } from "./rates";
import { convert } from "../utils/currencies";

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
