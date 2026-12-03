import { getDb } from "./index";

export interface Budget {
  id: number;
  categoryId: number;
  month: string; // 'YYYY-MM'
  limitAmount: number;
}

export interface BudgetWithCategory extends Budget {
  categoryName: string | null;
  categoryEmoji: string | null;
  categoryColor: string | null;
  spent: number;
}

/** Создаёт или обновляет лимит бюджета для пары (категория, месяц). month = 'YYYY-MM' */
export async function setBudget(
  categoryId: number,
  month: string,
  limitAmount: number,
): Promise<void> {
  const db = await getDb();
  await db.runAsync(
    `INSERT INTO budgets (category_id, month, limit_amount) VALUES (?, ?, ?)
     ON CONFLICT (category_id, month) DO UPDATE SET limit_amount = excluded.limit_amount`,
    [categoryId, month, limitAmount],
  );
}

export async function deleteBudget(id: number): Promise<void> {
  const db = await getDb();
  await db.runAsync("DELETE FROM budgets WHERE id = ?", [id]);
}

/** Прогресс одного бюджета: null, если бюджет не задан */
export async function getBudgetProgress(
  categoryId: number,
  month: string,
): Promise<{ limitAmount: number; spent: number } | null> {
  const db = await getDb();
  const row = await db.getFirstAsync<{
    limitAmount: number;
    spent: number | null;
  }>(
    `SELECT b.limit_amount AS limitAmount,
            (SELECT SUM(t.amount) FROM transactions t
              WHERE t.category_id = b.category_id AND t.type = 'expense'
                AND t.date LIKE b.month || '%') AS spent
     FROM budgets b
     WHERE b.category_id = ? AND b.month = ?`,
    [categoryId, month],
  );
  if (!row) return null;
  return { limitAmount: row.limitAmount, spent: row.spent ?? 0 };
}

/** Все бюджеты месяца с потраченными суммами по категориям */
export async function getBudgetsForMonth(
  month: string,
): Promise<BudgetWithCategory[]> {
  const db = await getDb();
  return db.getAllAsync<BudgetWithCategory>(
    `SELECT b.id, b.category_id AS categoryId, b.month, b.limit_amount AS limitAmount,
            c.name  AS categoryName,
            c.emoji AS categoryEmoji,
            c.color AS categoryColor,
            COALESCE((
              SELECT SUM(t.amount) FROM transactions t
              WHERE t.category_id = b.category_id AND t.type = 'expense'
                AND t.date LIKE b.month || '%'
            ), 0) AS spent
     FROM budgets b
     LEFT JOIN categories c ON c.id = b.category_id
     WHERE b.month = ?
     ORDER BY b.limit_amount DESC`,
    [month],
  );
}
