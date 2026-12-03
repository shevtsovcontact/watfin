import { getDb } from "./index";

export type TxType = "income" | "expense";

export interface Transaction {
  id: number;
  amount: number;
  type: TxType;
  categoryId: number | null;
  note: string | null;
  date: string;
}

export async function addTransaction(tx: Omit<Transaction, "id">) {
  const db = await getDb();
  const result = await db.runAsync(
    "INSERT INTO transactions (amount, type, category_id, note, date) VALUES (?, ?, ?, ?, ?)",
    tx.amount,
    tx.type,
    tx.categoryId,
    tx.note,
    tx.date,
  );
  return result.lastInsertRowId;
}

export async function getMonthlyTotals(month: string) {
  // month = '2026-11'
  const db = await getDb();
  const rows = await db.getAllAsync<{ type: TxType; total: number }>(
    `SELECT type, SUM(amount) as total FROM transactions
     WHERE date LIKE ? || '%' GROUP BY type`,
    [month],
  );
  const expense = rows.find((r) => r.type === "expense")?.total ?? 0;
  const income = rows.find((r) => r.type === "income")?.total ?? 0;
  return { income, expense, balance: income - expense };
}

export async function getRecentTransactions(limit = 10) {
  const db = await getDb();
  return db.getAllAsync<Transaction>(
    `SELECT id, amount, type, category_id AS categoryId, note, date
     FROM transactions
     ORDER BY date DESC, id DESC
     LIMIT ?`,
    [limit],
  );
}

export interface TransactionWithCategory extends Transaction {
  categoryName: string | null;
  categoryEmoji: string | null;
  categoryColor: string | null;
}

export async function getTransactionsByMonth(
  month: string,
): Promise<TransactionWithCategory[]> {
  const db = await getDb();
  return db.getAllAsync<TransactionWithCategory>(
    `SELECT t.id, t.amount, t.type, t.category_id AS categoryId, t.note, t.date,
            c.name  AS categoryName,
            c.emoji AS categoryEmoji,
            c.color AS categoryColor
     FROM transactions t
     LEFT JOIN categories c ON c.id = t.category_id
     WHERE t.date LIKE ? || '%'
     ORDER BY t.date DESC, t.id DESC`,
    [month],
  );
}

export async function getTransactionById(
  id: number,
): Promise<TransactionWithCategory | null> {
  const db = await getDb();
  return db.getFirstAsync<TransactionWithCategory>(
    `SELECT t.id, t.amount, t.type, t.category_id AS categoryId, t.note, t.date,
            c.name  AS categoryName,
            c.emoji AS categoryEmoji,
            c.color AS categoryColor
     FROM transactions t
     LEFT JOIN categories c ON c.id = t.category_id
     WHERE t.id = ?`,
    [id],
  );
}

export async function updateTransaction(
  id: number,
  tx: Omit<Transaction, "id">,
) {
  const db = await getDb();
  await db.runAsync(
    `UPDATE transactions
     SET amount = ?, type = ?, category_id = ?, note = ?, date = ?
     WHERE id = ?`,
    tx.amount,
    tx.type,
    tx.categoryId,
    tx.note,
    tx.date,
    id,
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
): Promise<CategoryStat[]> {
  const db = await getDb();
  return db.getAllAsync<CategoryStat>(
    `SELECT t.category_id AS categoryId,
            c.name  AS categoryName,
            c.emoji AS categoryEmoji,
            c.color AS categoryColor,
            SUM(t.amount) AS total
     FROM transactions t
     LEFT JOIN categories c ON c.id = t.category_id
     WHERE t.type = ? AND t.date LIKE ? || '%'
     GROUP BY t.category_id
     ORDER BY total DESC`,
    [type, month],
  );
}

export async function deleteTransactions(ids: number[]): Promise<void> {
  if (ids.length === 0) return;
  const db = await getDb();
  const placeholders = ids.map(() => "?").join(",");
  await db.runAsync(
    `DELETE FROM transactions WHERE id IN (${placeholders})`,
    ids,
  );
}
