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
