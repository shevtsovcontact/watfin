import { getDb } from "./connection";

export async function getSetting(key: string): Promise<string | null> {
  const db = await getDb();
  const row = await db.getFirstAsync<{ value: string }>(
    "SELECT value FROM app_meta WHERE key = ?",
    [key]
  );
  return row?.value ?? null;
}

export async function setSetting(key: string, value: string): Promise<void> {
  const db = await getDb();
  await db.runAsync(
    "INSERT OR REPLACE INTO app_meta (key, value) VALUES (?, ?)",
    [key, value]
  );
}

/** День начала бюджетного периода (1–28), по умолчанию 1. */
export async function getBudgetStartDay(): Promise<number> {
  const raw = await getSetting("budget_start_day");
  const n = raw ? Number(raw) : 1;
  if (!Number.isFinite(n) || n < 1 || n > 28) return 1;
  return n;
}
