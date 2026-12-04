import { getDb } from "./connection";
import { buildMonthRange } from "../utils/dateRange";
import { getDefaultAccount } from "./accounts";
import type { SQLiteBindValue } from "expo-sqlite";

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

export async function getMonthlyTotals(
  month: string,
  accountId?: number | null
) {
  // month = '2026-11'
  const db = await getDb();
  const accFilter = accountId != null ? "AND account_id = ?" : "";
  const params = accountId != null ? [month, accountId] : [month];
  const rows = await db.getAllAsync<{ type: TxType; total: number }>(
    `SELECT type, SUM(amount) as total FROM transactions
     WHERE date LIKE ? || '%' ${accFilter}
     GROUP BY type`,
    params
  );
  const expense = rows.find((r) => r.type === "expense")?.total ?? 0;
  const income = rows.find((r) => r.type === "income")?.total ?? 0;
  return { income, expense, balance: income - expense };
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
            c.name  AS categoryName,
            c.emoji AS categoryEmoji,
            c.color AS categoryColor
     FROM transactions t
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
            c.name  AS categoryName,
            c.emoji AS categoryEmoji,
            c.color AS categoryColor
     FROM transactions t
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
            c.name  AS categoryName,
            c.emoji AS categoryEmoji,
            c.color AS categoryColor
     FROM transactions t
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
}

export async function getCategoryStats(
  month: string,
  type: TxType = "expense",
  accountId?: number | null
): Promise<CategoryStat[]> {
  const db = await getDb();
  const accFilter = accountId != null ? "AND t.account_id = ?" : "";
  const params: SQLiteBindValue[] = [type, month];
  if (accountId != null) params.push(accountId);
  return db.getAllAsync<CategoryStat>(
    `SELECT t.category_id AS categoryId,
            c.name  AS categoryName,
            c.emoji AS categoryEmoji,
            c.color AS categoryColor,
            SUM(t.amount) AS total
     FROM transactions t
     LEFT JOIN categories c ON c.id = t.category_id
     WHERE t.type = ? AND t.date LIKE ? || '%' ${accFilter}
     GROUP BY t.category_id
     ORDER BY total DESC`,
    params
  );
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
}

/**
 * Возвращает totals за `monthsBack` месяцев подряд, включая `endMonth` (по умолчанию — текущий).
 * Пропущенные месяцы заполняются нулями. Порядок: от самого старого к `endMonth`.
 */
export async function getMonthlyTotalsRange(
  monthsBack: number,
  endMonth?: string,
  accountId?: number | null
): Promise<MonthlyTotal[]> {
  const db = await getDb();

  const months = buildMonthRange(monthsBack, endMonth);

  const from = months[0];
  const to = months[months.length - 1];
  const accFilter = accountId != null ? "AND account_id = ?" : "";
  const params: SQLiteBindValue[] = [from, to];
  if (accountId != null) params.push(accountId);
  const rows = await db.getAllAsync<{
    month: string;
    type: TxType;
    total: number;
  }>(
    `SELECT substr(date, 1, 7) AS month, type, SUM(amount) AS total
     FROM transactions
     WHERE substr(date, 1, 7) >= ? AND substr(date, 1, 7) <= ?
     ${accFilter}
     GROUP BY month, type`,
    params
  );

  const byMonth = new Map<string, { income: number; expense: number }>();
  for (const m of months) byMonth.set(m, { income: 0, expense: 0 });
  for (const r of rows) {
    const entry = byMonth.get(r.month);
    if (!entry) continue;
    if (r.type === "income") entry.income = r.total;
    else entry.expense = r.total;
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
