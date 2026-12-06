import { getDb } from "./connection";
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
  /** День месяца для monthly/yearly. null → из startDate. */
  anchorDay: number | null;
}

type RuleRow = Omit<RecurringRule, "isActive"> & { isActive: number };

export async function getRecurringRules(): Promise<RecurringRule[]> {
  const db = await getDb();
  return db.getAllAsync<RecurringRule>(
    `SELECT id, amount, type, category_id AS categoryId,
            account_id AS accountId, note,
            frequency, interval, start_date AS startDate, next_date AS nextDate,
            end_date AS endDate, is_active AS isActive,
            anchor_day AS anchorDay
     FROM recurring_rules
     ORDER BY is_active DESC, next_date ASC`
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
  anchorDay: number | null;
}): Promise<number> {
  const db = await getDb();
  const result = await db.runAsync(
    `INSERT INTO recurring_rules
    (amount, type, category_id, account_id, note, frequency, interval, start_date, next_date, end_date, anchor_day, is_active)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`,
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
      input.anchorDay,
    ]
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
    anchorDay: number | null;
  }
): Promise<void> {
  const db = await getDb();
  await db.runAsync(
    `UPDATE recurring_rules
     SET amount = ?, type = ?, category_id = ?, account_id = ?, note = ?,
         frequency = ?, interval = ?, end_date = ?, is_active = ?, anchor_day = ?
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
      patch.anchorDay,
      id,
    ]
  );
}

export async function deleteRecurringRule(id: number): Promise<void> {
  const db = await getDb();
  await db.runAsync("DELETE FROM recurring_rules WHERE id = ?", [id]);
}

export async function toggleRecurringRule(
  id: number,
  isActive: boolean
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
    "SELECT id FROM accounts WHERE is_default = 1 LIMIT 1"
  );
  const fallbackAccountId = defaultAcc?.id ?? null;
  const rules = await db.getAllAsync<RuleRow>(
    `SELECT id, amount, type, category_id AS categoryId,
            account_id AS accountId, note,
            frequency, interval, start_date AS startDate, next_date AS nextDate,
            end_date AS endDate, is_active AS isActive,
            anchor_day AS anchorDay
     FROM recurring_rules
     WHERE is_active = 1 AND next_date <= ?`,
    [today]
  );

  if (rules.length === 0) return 0;

  let created = 0;

  await db.withTransactionAsync(async () => {
    for (const rule of rules) {
      let next = rule.nextDate;
      let safety = 0;
      const anchorDay = rule.anchorDay ?? parseYmd(rule.startDate).getDate();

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
          ]
        );
        created += 1;
        next = advanceDate(next, rule.frequency, rule.interval, anchorDay);
        safety += 1;
      }

      // если end_date пройден — деактивируем правило
      const deactivate = (rule.endDate && next > rule.endDate) || safety >= 365;

      await db.runAsync(
        `UPDATE recurring_rules SET next_date = ?, is_active = ? WHERE id = ?`,
        [next, deactivate ? 0 : 1, rule.id]
      );
    }
  });

  return created;
}

export interface UpcomingRule {
  id: number;
  amount: number;
  type: "income" | "expense";
  note: string | null;
  accountId: number | null;
  categoryEmoji: string | null;
  nextDate: string; // YYYY-MM-DD
  accountName: string | null;
  accountCurrency: string | null;
}

/**
 * Активные правила, у которых next_date в ближайшие `days` календарных дней
 * (включая сегодня: если запуск processRecurringRules ещё не пройдёт,
 * пользователю полезно знать, что списание случится сегодня).
 */
export async function getUpcomingRules(
  days = 7,
  accountId?: number | null
): Promise<UpcomingRule[]> {
  const db = await getDb();
  const today = todayYmd();
  const limit = advanceDate(today, "daily", days, parseYmd(today).getDate());
  const accFilter = accountId != null ? "AND r.account_id = ?" : "";
  const params: (string | number)[] =
    accountId != null ? [today, limit, accountId] : [today, limit];
  return db.getAllAsync<UpcomingRule>(
    `SELECT r.id, r.amount, r.type,
            r.note, r.category_id AS categoryId,
            r.account_id AS accountId,
            r.next_date AS nextDate,
            c.emoji AS categoryEmoji,
            a.name AS accountName,
            a.currency AS accountCurrency
     FROM recurring_rules r
     LEFT JOIN accounts a ON a.id = r.account_id
     LEFT JOIN categories c ON c.id = r.category_id
     WHERE r.is_active = 1 AND r.next_date >= ? AND r.next_date <= ?
     ${accFilter}
     ORDER BY r.next_date ASC`,
    params
  );
}

export async function setAnchorDay(
  id: number,
  anchorDay: number | null
): Promise<void> {
  const db = await getDb();
  await db.runAsync("UPDATE recurring_rules SET anchor_day = ? WHERE id = ?", [
    anchorDay,
    id,
  ]);
}
