/** Локальный ключ месяца из Date, без UTC-сдвига: 'YYYY-MM'. */
export const monthKeyOf = (d: Date): string =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;

/**
 * Возвращает `monthsBack` последовательных ключей 'YYYY-MM',
 * заканчивая `endMonth` (по умолчанию — текущий месяц).
 * Порядок: от самого старого к `endMonth`.
 *
 * Корректно переходит через границу года: ['2025-11', '2025-12', '2026-01'].
 */
export function buildMonthRange(
  monthsBack: number,
  endMonth?: string,
): string[] {
  const end = endMonth ?? monthKeyOf(new Date());
  const [ey, em] = end.split("-").map(Number);
  const out: string[] = [];
  for (let i = monthsBack - 1; i >= 0; i--) {
    out.push(monthKeyOf(new Date(ey, em - 1 - i, 1)));
  }
  return out;
}
