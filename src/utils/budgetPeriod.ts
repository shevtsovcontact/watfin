import { parseLocalDate, toLocalYmd } from "./dates";

const pad = (n: number) => String(n).padStart(2, "0");

/**
 * Границы бюджетного периода для месяца `monthKey` ('YYYY-MM') при старте `startDay` (1–28).
 * Например, startDay=25: '2026-12' → { from: '2026-11-25', to: '2026-12-24' }.
 * startDay=1 → обычный календарный месяц (1–31).
 */
export function getBudgetPeriodBounds(
  monthKey: string,
  startDay: number
): { from: string; to: string } {
  const [y, m] = monthKey.split("-").map(Number);
  const safeStart = Math.min(Math.max(1, startDay), 28);

  if (safeStart === 1) {
    const lastDay = new Date(y, m, 0).getDate();
    return {
      from: `${y}-${pad(m)}-01`,
      to: `${y}-${pad(m)}-${pad(lastDay)}`,
    };
  }

  // from: startDay в текущем месяце; to: (startDay - 1) следующего
  const fromDate = new Date(y, m - 1, safeStart);
  const toDate = new Date(y, m, safeStart - 1);

  return { from: toLocalYmd(fromDate), to: toLocalYmd(toDate) };
}

/** Человекочитаемая подпись периода: «25 ноя — 24 дек». */
export function formatBudgetPeriod(monthKey: string, startDay: number): string {
  if (startDay <= 1) return "";
  const { from, to } = getBudgetPeriodBounds(monthKey, startDay);
  const f = parseLocalDate(from);
  const t = parseLocalDate(to);
  const fmt = (d: Date) =>
    d.toLocaleDateString("ru-RU", { day: "numeric", month: "short" });
  return `${fmt(f)} — ${fmt(t)}`;
}

/** Проверить, попадает ли дата в период. */
export function isInBudgetPeriod(
  ymd: string,
  monthKey: string,
  startDay: number
): boolean {
  const { from, to } = getBudgetPeriodBounds(monthKey, startDay);
  return ymd >= from && ymd <= to;
}
