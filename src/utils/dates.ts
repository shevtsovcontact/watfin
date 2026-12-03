/** 'YYYY-MM-DD' → локальная Date (без UTC-сдвига). */
export const parseLocalDate = (ymd: string): Date => {
  const [y, m, d] = ymd.split("-").map(Number);
  return new Date(y, m - 1, d);
};

/** Date → 'YYYY-MM-DD' по локальному времени. */
export const toLocalYmd = (date: Date): string =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(
    date.getDate(),
  ).padStart(2, "0")}`;

/** Сегодня в формате 'YYYY-MM-DD'. */
export const todayYmd = (): string => toLocalYmd(new Date());

export type AdvanceFrequency = "daily" | "weekly" | "monthly" | "yearly";

/**
 * Аккуратно двигает дату на `frequency * interval` вперёд.
 * Для месяцев/лет — если дня не существует (31 фев), берёт последний день месяца.
 * Не использует UTC-операции, работает с локальными компонентами Date.
 */
export function advanceDate(
  ymd: string,
  frequency: AdvanceFrequency,
  interval: number,
  anchorDay?: number,
): string {
  const d = parseLocalDate(ymd);
  switch (frequency) {
    case "daily":
      d.setDate(d.getDate() + interval);
      break;
    case "weekly":
      d.setDate(d.getDate() + 7 * interval);
      break;
    case "monthly": {
      const day = anchorDay ?? d.getDate();
      d.setDate(1);
      d.setMonth(d.getMonth() + interval);
      const lastDay = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
      d.setDate(Math.min(day, lastDay));
      break;
    }
    case "yearly": {
      const day = anchorDay ?? d.getDate();
      const month = d.getMonth();
      d.setDate(1);
      d.setFullYear(d.getFullYear() + interval);
      d.setMonth(month);
      const lastDay = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
      d.setDate(Math.min(day, lastDay));
      break;
    }
  }
  return toLocalYmd(d);
}
