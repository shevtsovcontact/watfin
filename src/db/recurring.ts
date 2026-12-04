import { getDb } from "./index";
import {
  advanceDate,
  todayYmd,
  parseLocalDate as parseYmd,
} from "../utils/dates";

// Реэкспорт для обратной совместимости: если что-то импортирует
// advanceDate из recurring.ts — продолжит работать.
export { advanceDate };

export type RecurringFrequency = "daily" | "weekly" | "monthly" | "yearly";

export interface RecurringRule {
  id: number;
  amount: number;
  type: "income" | "expense";
  categoryId: number | null;
  accountId: number | null;
  note: string | null;
  frequency: RecurringFrequency;
  interval: number;
  startDate: string; // YYYY-MM-DD
  nextDate: string; // YYYY-MM-DD
  endDate: string | null;
  isActive: number; // 0 | 1
}

type RuleRow = Omit<RecurringRule, "isActive"> & { isActive: number };

export async function getRecurringRules(): Promise<RecurringRule[]> {
  const db = await getDb();
  return db.getAllAsync<RecurringRule>(
    `SELECT id, amount, type, category_id AS categoryId,
            account_id AS accountId, note,
            frequency, interval, start_date AS startDate, next_date AS nextDate,
            end_date AS endDate, is_active AS isActive
     FROM recurring_rules
     ORDER BY is_active DESC, next_date ASC`,
  );
}

export async function createRecurringRule(input: {
  amount: number;
  type: "income" | "expense";
  categoryId: number | null;
  accountId: number | null;
  note: string | null;
  frequency: RecurringFrequency;
  interval: number;
  startDate: string;
  endDate: string | null;
}): Promise<number> {
  const db = await getDb();
  const result = await db.runAsync(
    `INSERT INTO recurring_rules
       (amount, type, category_id, account_id, note, frequency, interval, start_date, next_date, end_date, is_active)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`,
    [
      input.amount,
      input.type,
      input.categoryId,
      input.accountId,
      input.note,
      input.frequency,
      input.interval,
      input.startDate,
      input.startDate,
      input.endDate,
    ],
  );
  return result.lastInsertRowId;
}

export async function updateRecurringRule(
  id: number,
  patch: {
    amount: number;
    type: "income" | "expense";
    categoryId: number | null;
    accountId: number | null;
    note: string | null;
    frequency: RecurringFrequency;
    interval: number;
    endDate: string | null;
    isActive: number;
  },
): Promise<void> {
  const db = await getDb();
  await db.runAsync(
    `UPDATE recurring_rules
     SET amount = ?, type = ?, category_id = ?, account_id = ?, note = ?,
         frequency = ?, interval = ?, end_date = ?, is_active = ?
     WHERE id = ?`,
    [
      patch.amount,
      patch.type,
      patch.categoryId,
      patch.accountId,
      patch.note,
      patch.frequency,
      patch.interval,
      patch.endDate,
      patch.isActive,
      id,
    ],
  );
}

export async function deleteRecurringRule(id: number): Promise<void> {
  const db = await getDb();
  await db.runAsync("DELETE FROM recurring_rules WHERE id = ?", [id]);
}

export async function toggleRecurringRule(
  id: number,
  isActive: boolean,
): Promise<void> {
  const db = await getDb();
  await db.runAsync("UPDATE recurring_rules SET is_active = ? WHERE id = ?", [
    isActive ? 1 : 0,
    id,
  ]);
}

/**
 * Применяет все активные правила: для каждого генерирует транзакции
 * за все даты от next_date до сегодня включительно, затем сдвигает next_date.
 * Возвращает количество созданных транзакций.
 */
export async function processRecurringRules(): Promise<number> {
  const db = await getDb();
  const today = todayYmd();

  const defaultAcc = await db.getFirstAsync<{ id: number }>(
    "SELECT id FROM accounts WHERE is_default = 1 LIMIT 1",
  );
  const fallbackAccountId = defaultAcc?.id ?? null;
  const rules = await db.getAllAsync<RuleRow>(
    `SELECT id, amount, type, category_id AS categoryId,
            account_id AS accountId, note,
            frequency, interval, start_date AS startDate, next_date AS nextDate,
            end_date AS endDate, is_active AS isActive
     FROM recurring_rules
     WHERE is_active = 1 AND next_date <= ?`,
    [today],
  );

  if (rules.length === 0) return 0;

  let created = 0;

  await db.withTransactionAsync(async () => {
    for (const rule of rules) {
      let next = rule.nextDate;
      let safety = 0;
      const anchorDay = parseYmd(rule.startDate).getDate();

      while (next <= today && safety < 365) {
        // если есть end_date и next перевалил за него — стоп
        if (rule.endDate && next > rule.endDate) break;

        await db.runAsync(
          `INSERT INTO transactions (amount, type, category_id, note, date, account_id)
           VALUES (?, ?, ?, ?, ?, ?)`,
          [
            rule.amount,
            rule.type,
            rule.categoryId,
            rule.note,
            next,
            rule.accountId ?? fallbackAccountId,
          ],
        );
        created += 1;
        next = advanceDate(next, rule.frequency, rule.interval, anchorDay);
        safety += 1;
      }

      // если end_date пройден — деактивируем правило
      const deactivate = (rule.endDate && next > rule.endDate) || safety >= 365;

      await db.runAsync(
        `UPDATE recurring_rules SET next_date = ?, is_active = ? WHERE id = ?`,
        [next, deactivate ? 0 : 1, rule.id],
      );
    }
  });

  return created;
}
