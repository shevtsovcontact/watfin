import { getDb } from "./connection";
import { buildMonthRange } from "../utils/dateRange";
import { getDefaultAccount } from "./accounts";
import type { SQLiteBindValue } from "expo-sqlite";
import { tryConvertValue, getRatesOrNull } from "./convert";

export type TxType = "income" | "expense";

export interface Transaction {
  id: number;
  amount: number;
  type: TxType;
  categoryId: number | null;
  accountId?: number | null;
  note: string | null;
  date: string;
  receiptUri?: string | null;
  currency?: string | null; // v11
}

export async function addTransaction(tx: Omit<Transaction, "id">) {
  const db = await getDb();
  let accountId = tx.accountId ?? null;
  if (accountId == null) {
    const acc = await getDefaultAccount();
    accountId = acc.id;
  }
  // Валюта операции = валюта счёта, на котором она создаётся.
  const accRow = await db.getFirstAsync<{ currency: string }>(
    "SELECT currency FROM accounts WHERE id = ?",
    [accountId]
  );
  const result = await db.runAsync(
    "INSERT INTO transactions (amount, type, category_id, note, date, account_id, receipt_uri, currency) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
    [
      tx.amount,
      tx.type,
      tx.categoryId,
      tx.note,
      tx.date,
      accountId,
      tx.receiptUri ?? null,
      accRow?.currency ?? null,
    ]
  );
  return result.lastInsertRowId;
}

export interface MonthlyTotalsResult {
  income: number;
  expense: number;
  balance: number;
  incomplete: boolean;
}

export async function getMonthlyTotals(
  month: string,
  accountId?: number | null,
  convertTo?: string | null
): Promise<MonthlyTotalsResult> {
  const db = await getDb();

  if (accountId != null && convertTo == null) {
    const rows = await db.getAllAsync<{ type: TxType; total: number }>(
      `SELECT type, SUM(amount) as total FROM transactions
       WHERE date LIKE ? || '%' AND account_id = ?
       GROUP BY type`,
      [month, accountId]
    );
    const expense = rows.find((r) => r.type === "expense")?.total ?? 0;
    const income = rows.find((r) => r.type === "income")?.total ?? 0;
    return { income, expense, balance: income - expense, incomplete: false };
  }

  const rows = await db.getAllAsync<{
    type: TxType;
    cur: string | null;
    total: number;
  }>(
    `SELECT t.type AS type,
            COALESCE(t.currency, a.currency) AS cur,
            SUM(t.amount) AS total
     FROM transactions t
     LEFT JOIN accounts a ON a.id = t.account_id
     WHERE t.date LIKE ? || '%' ${accountId != null ? "AND t.account_id = ?" : ""}
     GROUP BY t.type, cur`,
    accountId != null ? [month, accountId] : [month]
  );

  const rates = await getRatesOrNull();
  let incomplete = false;
  const income = rows
    .filter((r) => r.type === "income")
    .reduce((acc, r) => {
      const v = tryConvertValue(r.total, r.cur, convertTo ?? null, rates);
      if (v === null) {
        incomplete = true;
        return acc;
      }
      return acc + v;
    }, 0);
  const expense = rows
    .filter((r) => r.type === "expense")
    .reduce((acc, r) => {
      const v = tryConvertValue(r.total, r.cur, convertTo ?? null, rates);
      if (v === null) {
        incomplete = true;
        return acc;
      }
      return acc + v;
    }, 0);
  return { income, expense, balance: income - expense, incomplete };
}

export async function getRecentTransactions(
  limit = 10,
  accountId?: number | null
): Promise<TransactionWithCategory[]> {
  const db = await getDb();
  const where = accountId != null ? "WHERE t.account_id = ?" : "";
  const params = accountId != null ? [accountId, limit] : [limit];
  return db.getAllAsync<TransactionWithCategory>(
    `SELECT t.id, t.amount, t.type, t.category_id AS categoryId,
            t.account_id AS accountId, t.note, t.date, t.receipt_uri AS receiptUri,
                        COALESCE(t.currency, a.currency) AS currency,
                        a.name AS accountName,
            c.name  AS categoryName,
            c.emoji AS categoryEmoji,
            c.color AS categoryColor
          FROM transactions t
     LEFT JOIN accounts a ON a.id = t.account_id
     LEFT JOIN categories c ON c.id = t.category_id
     ${where}
     ORDER BY t.date DESC, t.id DESC
     LIMIT ?`,
    params
  );
}

export interface TransactionWithCategory extends Transaction {
  categoryName: string | null;
  categoryEmoji: string | null;
  categoryColor: string | null;
  accountName?: string | null;
}

export async function getTransactionsByMonth(
  month: string,
  accountId?: number | null
): Promise<TransactionWithCategory[]> {
  const db = await getDb();
  const accFilter = accountId != null ? "AND t.account_id = ?" : "";
  const params = accountId != null ? [month, accountId] : [month];
  return db.getAllAsync<TransactionWithCategory>(
    `SELECT t.id, t.amount, t.type, t.category_id AS categoryId,
            t.account_id AS accountId, t.note, t.date, t.receipt_uri AS receiptUri,
                        COALESCE(t.currency, a.currency) AS currency,
                        a.name AS accountName,
            c.name  AS categoryName,
            c.emoji AS categoryEmoji,
            c.color AS categoryColor
          FROM transactions t
     LEFT JOIN accounts a ON a.id = t.account_id
     LEFT JOIN categories c ON c.id = t.category_id
     WHERE t.date LIKE ? || '%'
     ${accFilter}
     ORDER BY t.date DESC, t.id DESC`,
    params
  );
}

export async function getTransactionById(
  id: number
): Promise<TransactionWithCategory | null> {
  const db = await getDb();
  return db.getFirstAsync<TransactionWithCategory>(
    `SELECT t.id, t.amount, t.type, t.category_id AS categoryId,
            t.account_id AS accountId, t.note, t.date, t.receipt_uri AS receiptUri,
                        COALESCE(t.currency, a.currency) AS currency,
                        a.name AS accountName,
            c.name  AS categoryName,
            c.emoji AS categoryEmoji,
            c.color AS categoryColor
          FROM transactions t
     LEFT JOIN accounts a ON a.id = t.account_id
     LEFT JOIN categories c ON c.id = t.category_id
     WHERE t.id = ?`,
    [id]
  );
}

export async function updateTransaction(
  id: number,
  tx: Omit<Transaction, "id">
) {
  const db = await getDb();
  const cur = await db.getFirstAsync<{ account_id: number | null }>(
    "SELECT account_id FROM transactions WHERE id = ?",
    [id]
  );
  const accountId =
    tx.accountId !== undefined ? tx.accountId : (cur?.account_id ?? null);
  const accRow = await db.getFirstAsync<{ currency: string }>(
    "SELECT currency FROM accounts WHERE id = ?",
    [accountId]
  );
  await db.runAsync(
    `UPDATE transactions
     SET amount = ?, type = ?, category_id = ?, note = ?, date = ?, account_id = ?, receipt_uri = ?, currency = ?
     WHERE id = ?`,
    [
      tx.amount,
      tx.type,
      tx.categoryId,
      tx.note,
      tx.date,
      accountId,
      tx.receiptUri ?? null,
      accRow?.currency ?? null,
      id,
    ]
  );
}

export async function deleteTransaction(id: number) {
  const db = await getDb();
  await db.runAsync("DELETE FROM transactions WHERE id = ?", [id]);
}

export interface CategoryStat {
  categoryId: number | null;
  categoryName: string | null;
  categoryEmoji: string | null;
  categoryColor: string | null;
  total: number;
  incomplete?: boolean;
}

export async function getCategoryStats(
  month: string,
  type: TxType = "expense",
  accountId?: number | null,
  convertTo?: string | null
): Promise<CategoryStat[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<CategoryStat & { cur: string | null }>(
    `SELECT t.category_id AS categoryId,
            c.name  AS categoryName,
            c.emoji AS categoryEmoji,
            c.color AS categoryColor,
            COALESCE(t.currency, a.currency) AS cur,
            SUM(t.amount) AS total
     FROM transactions t
     LEFT JOIN accounts a ON a.id = t.account_id
     LEFT JOIN categories c ON c.id = t.category_id
     WHERE t.type = ? AND t.date LIKE ? || '%' ${accountId != null ? "AND t.account_id = ?" : ""}
     GROUP BY t.category_id, cur
     ORDER BY total DESC`,
    accountId != null ? [type, month, accountId] : [type, month]
  );

  // Сливаем валютные части в одну строку на категорию.
  const merged = new Map<number | null, CategoryStat>();
  const rates = convertTo != null ? await getRatesOrNull() : null;
  for (const r of rows) {
    let entry = merged.get(r.categoryId);
    if (!entry) {
      entry = {
        categoryId: r.categoryId,
        categoryName: r.categoryName,
        categoryEmoji: r.categoryEmoji,
        categoryColor: r.categoryColor,
        total: 0,
      };
      merged.set(r.categoryId, entry);
    }
    const v = tryConvertValue(r.total, r.cur, convertTo, rates);
    if (v === null) entry.incomplete = true;
    else entry.total += v;
  }
  return [...merged.values()].sort((a, b) => b.total - a.total);
}

export async function deleteTransactions(ids: number[]): Promise<void> {
  if (ids.length === 0) return;
  const db = await getDb();
  const placeholders = ids.map(() => "?").join(",");
  await db.runAsync(
    `DELETE FROM transactions WHERE id IN (${placeholders})`,
    ids
  );
}

export interface MonthlyTotal {
  month: string; // 'YYYY-MM'
  income: number;
  expense: number;
  incomplete?: boolean;
}

/**
 * Возвращает totals за `monthsBack` месяцев подряд, включая `endMonth` (по умолчанию — текущий).
 * Пропущенные месяцы заполняются нулями. Порядок: от самого старого к `endMonth`.
 */
export async function getMonthlyTotalsRange(
  monthsBack: number,
  endMonth?: string,
  accountId?: number | null,
  convertTo?: string | null
): Promise<MonthlyTotal[]> {
  const db = await getDb();

  const months = buildMonthRange(monthsBack, endMonth);

  const from = months[0];
  const to = months[months.length - 1];
  const params: SQLiteBindValue[] = [from, to];
  if (accountId != null) params.push(accountId);
  const rows = await db.getAllAsync<{
    month: string;
    type: TxType;
    cur: string | null;
    total: number;
  }>(
    `SELECT substr(t.date, 1, 7) AS month, t.type AS type,
            COALESCE(t.currency, a.currency) AS cur,
            SUM(t.amount) AS total
     FROM transactions t
     LEFT JOIN accounts a ON a.id = t.account_id
     WHERE substr(t.date, 1, 7) >= ? AND substr(t.date, 1, 7) <= ?
     ${accountId != null ? "AND t.account_id = ?" : ""}
     GROUP BY month, t.type, cur`,
    params
  );

  const rates = convertTo != null ? await getRatesOrNull() : null;
  const byMonth = new Map<
    string,
    { income: number; expense: number; incomplete?: boolean }
  >();
  for (const m of months) byMonth.set(m, { income: 0, expense: 0 });
  for (const r of rows) {
    const entry = byMonth.get(r.month);
    if (!entry) continue;
    // ВАЖНО: +=, а не = — теперь на месяц приходится несколько валютных частей
    const v = tryConvertValue(r.total, r.cur, convertTo ?? null, rates);
    if (v === null) {
      // запоминаем, что месяц неполный — через отдельный флаг на entry
      (entry as { incomplete?: boolean }).incomplete = true;
    } else if (r.type === "income") entry.income += v;
    else entry.expense += v;
  }

  return months.map((month) => ({ month, ...byMonth.get(month)! }));
}

export async function getAccountBalance(
  accountId?: number | null
): Promise<number> {
  const db = await getDb();

  const txWhere = accountId != null ? "WHERE account_id = ?" : "";
  const txParams = accountId != null ? [accountId] : [];
  const txRow = await db.getFirstAsync<{ net: number }>(
    `SELECT COALESCE(SUM(CASE WHEN type = 'income' THEN amount ELSE -amount END), 0) AS net
     FROM transactions ${txWhere}`,
    txParams
  );

  const accRow =
    accountId != null
      ? await db.getFirstAsync<{ ib: number }>(
          "SELECT initial_balance AS ib FROM accounts WHERE id = ?",
          [accountId]
        )
      : await db.getFirstAsync<{ ib: number }>(
          "SELECT COALESCE(SUM(initial_balance), 0) AS ib FROM accounts"
        );

  const trRow =
    accountId != null
      ? await db.getFirstAsync<{ d: number }>(
          `SELECT COALESCE(SUM(
             CASE WHEN to_account_id = ? THEN COALESCE(to_amount, amount)
                  ELSE -amount END), 0) AS d
           FROM transfers WHERE from_account_id = ? OR to_account_id = ?`,
          [accountId, accountId, accountId]
        )
      : { d: 0 };

  return (txRow?.net ?? 0) + (accRow?.ib ?? 0) + (trRow?.d ?? 0);
}

export interface CategoryAvg {
  categoryId: number;
  categoryName: string | null;
  categoryEmoji: string | null;
  categoryColor: string | null;
  avg: number; // средние траты за полные месяцы до `month`
  monthsCounted: number;
  incomplete?: boolean;
}

/**
 * Средние траты по категориям за последние 3 полных месяца до `month`
 * (сам `month` не учитывается). Месяцы, когда приложения ещё не было —
 * то есть раньше самой первой операции в базе, — в среднее не входят:
 * у нового пользователя среднее считается по реально накопленной истории.
 */
export async function getCategoryAverages(
  month: string,
  accountId?: number | null,
  convertTo?: string | null
): Promise<CategoryAvg[]> {
  const db = await getDb();

  const prevMonths = buildMonthRange(4, month).slice(0, 3);
  if (prevMonths.length === 0) return [];

  const earliest = await db.getFirstAsync<{ m: string | null }>(
    "SELECT MIN(substr(date, 1, 7)) AS m FROM transactions"
  );
  if (!earliest?.m) return [];
  const months = prevMonths.filter((m) => m >= earliest.m!);
  if (months.length === 0) return [];

  const placeholders = months.map(() => "?").join(",");
  const accFilter = accountId != null ? "AND t.account_id = ?" : "";
  // ВАЖНО: только месяцы. 'expense' в SQL инлайном — пушить его сюда нельзя,
  // иначе он съест первый плейсхолдер IN и сдвинет все даты.
  const params: SQLiteBindValue[] = [...months];
  if (accountId != null) params.push(accountId);

  const rows = await db.getAllAsync<{
    categoryId: number;
    categoryName: string | null;
    categoryEmoji: string | null;
    categoryColor: string | null;
    cur: string | null;
    total: number;
  }>(
    `SELECT t.category_id AS categoryId,
            c.name  AS categoryName,
            c.emoji AS categoryEmoji,
            c.color AS categoryColor,
            COALESCE(t.currency, a.currency) AS cur,
            SUM(t.amount) AS total
     FROM transactions t
     LEFT JOIN accounts a ON a.id = t.account_id
     LEFT JOIN categories c ON c.id = t.category_id
     WHERE t.type = 'expense' AND t.category_id IS NOT NULL
       AND substr(t.date, 1, 7) IN (${placeholders})
       ${accFilter}
     GROUP BY t.category_id, cur`,
    params
  );

  const rates = convertTo != null ? await getRatesOrNull() : null;
  const merged = new Map<number, CategoryAvg>();
  for (const r of rows) {
    let entry = merged.get(r.categoryId);
    if (!entry) {
      entry = {
        categoryId: r.categoryId,
        categoryName: r.categoryName,
        categoryEmoji: r.categoryEmoji,
        categoryColor: r.categoryColor,
        avg: 0,
        monthsCounted: months.length,
      };
      merged.set(r.categoryId, entry);
    }
    const v = tryConvertValue(r.total, r.cur, convertTo, rates);
    if (v === null) entry.incomplete = true;
    else entry.avg += v;
  }
  for (const entry of merged.values()) {
    entry.avg = entry.avg / entry.monthsCounted;
  }
  return [...merged.values()].sort((a, b) => b.avg - a.avg);
}

/**
 * Глобальный поиск по операциям (вся база, не один месяц).
 * Ищет по заметке, категории и имени счёта. Пустой запрос → [].
 * Пустой намеренно, чтобы не тянуть всю базу при пустом инпуте.
 */
export async function searchTransactions(
  query: string,
  limit = 200
): Promise<TransactionWithCategory[]> {
  const q = query.trim();
  if (!q) return [];
  const db = await getDb();
  const like = `%${q.replace(/[%_]/g, "\\$&")}%`;
  return db.getAllAsync<TransactionWithCategory>(
    `SELECT t.id, t.amount, t.type, t.category_id AS categoryId,
            t.account_id AS accountId, t.note, t.date,
            t.receipt_uri AS receiptUri,
            COALESCE(t.currency, a.currency) AS currency,
            a.name AS accountName,
            c.name  AS categoryName,
            c.emoji AS categoryEmoji,
            c.color AS categoryColor
     FROM transactions t
     LEFT JOIN accounts a ON a.id = t.account_id
     LEFT JOIN categories c ON c.id = t.category_id
     WHERE t.note LIKE ? ESCAPE '\\'
        OR c.name  LIKE ? ESCAPE '\\'
        OR a.name  LIKE ? ESCAPE '\\'
     ORDER BY t.date DESC, t.id DESC
     LIMIT ?`,
    [like, like, like, limit]
  );
}

/** Все операции для экспорта (вся история, включая имена категорий и счетов). */
export async function getAllTransactionsForExport(): Promise<
  TransactionWithCategory[]
> {
  const db = await getDb();
  return db.getAllAsync<TransactionWithCategory>(
    `SELECT t.id, t.amount, t.type, t.category_id AS categoryId,
            t.account_id AS accountId, t.note, t.date,
            t.receipt_uri AS receiptUri,
            COALESCE(t.currency, a.currency) AS currency,
            a.name AS accountName,
            c.name  AS categoryName,
            c.emoji AS categoryEmoji,
            c.color AS categoryColor
     FROM transactions t
     LEFT JOIN accounts a ON a.id = t.account_id
     LEFT JOIN categories c ON c.id = t.category_id
     ORDER BY t.date DESC, t.id DESC`
  );
}

export type AmountQuery =
  | { kind: "eq"; value: number }
  | { kind: "min"; value: number }
  | { kind: "max"; value: number }
  | { kind: "range"; min: number; max: number };

export function parseAmountQuery(raw: string): AmountQuery | null {
  const s = raw.trim().replace(/\s+/g, "").replace(",", ".");
  if (/^\d+(?:\.\d+)?$/.test(s)) return { kind: "eq", value: Number(s) };
  const gt = s.match(/^>(\d+(?:\.\d+)?)$/);
  if (gt) return { kind: "min", value: Number(gt[1]) };
  const lt = s.match(/^<(\d+(?:\.\d+)?)$/);
  if (lt) return { kind: "max", value: Number(lt[1]) };
  const rng = s.match(/^(\d+(?:\.\d+)?)-(\d+(?:\.\d+)?)$/);
  if (rng) {
    const a = Number(rng[1]);
    const b = Number(rng[2]);
    return { kind: "range", min: Math.min(a, b), max: Math.max(a, b) };
  }
  return null;
}

export async function searchTransactionsByAmount(
  q: AmountQuery,
  limit = 200
): Promise<TransactionWithCategory[]> {
  const db = await getDb();
  let where = "";
  const params: SQLiteBindValue[] = [];
  if (q.kind === "eq") {
    where = "WHERE t.amount = ?";
    params.push(q.value);
  } else if (q.kind === "min") {
    where = "WHERE t.amount >= ?";
    params.push(q.value);
  } else if (q.kind === "max") {
    where = "WHERE t.amount <= ?";
    params.push(q.value);
  } else {
    where = "WHERE t.amount BETWEEN ? AND ?";
    params.push(q.min, q.max);
  }
  params.push(limit);
  return db.getAllAsync<TransactionWithCategory>(
    `SELECT t.id, t.amount, t.type, t.category_id AS categoryId,
            t.account_id AS accountId, t.note, t.date,
            t.receipt_uri AS receiptUri,
            COALESCE(t.currency, a.currency) AS currency,
            a.name AS accountName,
            c.name  AS categoryName,
            c.emoji AS categoryEmoji,
            c.color AS categoryColor
     FROM transactions t
     LEFT JOIN accounts a ON a.id = t.account_id
     LEFT JOIN categories c ON c.id = t.category_id
     ${where}
     ORDER BY t.date DESC, t.id DESC
     LIMIT ?`,
    params
  );
}

export async function getTransactionsByRange(
  fromYmd: string,
  toYmd: string,
  accountId?: number | null
): Promise<TransactionWithCategory[]> {
  const db = await getDb();
  const accFilter = accountId != null ? "AND t.account_id = ?" : "";
  const params: SQLiteBindValue[] = [fromYmd, toYmd];
  if (accountId != null) params.push(accountId);
  return db.getAllAsync<TransactionWithCategory>(
    `SELECT t.id, t.amount, t.type, t.category_id AS categoryId,
            t.account_id AS accountId, t.note, t.date,
            t.receipt_uri AS receiptUri,
            COALESCE(t.currency, a.currency) AS currency,
            a.name AS accountName,
            c.name  AS categoryName,
            c.emoji AS categoryEmoji,
            c.color AS categoryColor
     FROM transactions t
     LEFT JOIN accounts a ON a.id = t.account_id
     LEFT JOIN categories c ON c.id = t.category_id
     WHERE t.date >= ? AND t.date <= ? ${accFilter}
     ORDER BY t.date DESC, t.id DESC`,
    params
  );
}
