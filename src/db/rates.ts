import { getDb } from "./connection";

// currency-api: без ключа, без лимитов, обновление раз в сутки.
// Официально просится фолбэк: jsdelivr → currency-api.pages.dev.
const SOURCES = [
  "https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/byn.json",
  "https://latest.currency-api.pages.dev/v1/currencies/byn.json",
];

const META_RATES = "rates_cache";

export type RatesInfo = {
  rates: Record<string, number>;
  date: string;
  fetchedAt?: string; // когда именно мы скачали
} | null;

export async function getRates(): Promise<RatesInfo> {
  const db = await getDb();
  const row = await db.getFirstAsync<{ value: string }>(
    "SELECT value FROM app_meta WHERE key = ?",
    [META_RATES]
  );
  if (!row?.value) return null;
  try {
    return JSON.parse(row.value) as NonNullable<RatesInfo>;
  } catch {
    return null;
  }
}

/** Хранится формат «BYN за единицу валюты», источник — база BYN. Возвращает null, если ни один источник не ответил. */
export async function refreshRates(): Promise<RatesInfo> {
  for (const url of SOURCES) {
    try {
      const res = await fetch(url);
      if (!res.ok) continue;
      const json = (await res.json()) as {
        date?: string;
        byn?: Record<string, unknown>;
      };
      const raw = json.byn;
      if (!raw || typeof raw !== "object") continue;

      // API отдаёт курсы с базой BYN: "units per 1 BYN" (usd ≈ 0.329).
      // В кэше храним обратный формат — "BYN per unit" (usd ≈ 3.036),
      // именно его ожидает convert(): from * rates[to].
      const rates: Record<string, number> = { byn: 1 };
      for (const [k, v] of Object.entries(raw)) {
        if (typeof v === "number" && Number.isFinite(v) && v > 0) {
          rates[k.toLowerCase()] = 1 / v;
        }
      }

      const fetchedAt = new Date().toISOString();
      const date = json.date ?? fetchedAt.slice(0, 10);
      const db = await getDb();
      await db.runAsync(
        `INSERT INTO app_meta (key, value) VALUES (?, ?)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
        [META_RATES, JSON.stringify({ rates, date, fetchedAt })]
      );
      return { rates, date, fetchedAt };
    } catch {
      continue; // сеть недоступна — пробуем следующий источник
    }
  }
  return null;
}

/** Кэш, а если его нет — первая загрузка. Оффлайн при пустом кэше → null. */
export async function getRatesOrRefresh(): Promise<RatesInfo> {
  const cached = await getRates();
  return cached ?? refreshRates();
}

/** Кэш моложе maxAgeHours — возвращаем его. Иначе тихо обновляем. */
export async function refreshRatesIfStale(
  maxAgeHours = 12
): Promise<RatesInfo> {
  const cached = await getRates();
  if (cached?.fetchedAt) {
    const age = Date.now() - Date.parse(cached.fetchedAt);
    if (Number.isFinite(age) && age < maxAgeHours * 3600_000) return cached;
  }
  return refreshRates();
}
