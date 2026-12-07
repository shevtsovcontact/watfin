import { getDb } from "./connection";
import { convertValue, getRatesOrNull } from "./convert";
import { getSetting } from "./settings";
import { getBudgetPeriodBounds } from "../utils/budgetPeriod";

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
  limitAmount: number
): Promise<void> {
  const db = await getDb();
  await db.runAsync(
    `INSERT INTO budgets (category_id, month, limit_amount) VALUES (?, ?, ?)
     ON CONFLICT (category_id, month) DO UPDATE SET limit_amount = excluded.limit_amount`,
    [categoryId, month, limitAmount]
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
  convertTo?: string | null
): Promise<{ limitAmount: number; spent: number } | null> {
  const db = await getDb();
  const row = await db.getFirstAsync<{ limitAmount: number }>(
    "SELECT limit_amount AS limitAmount FROM budgets WHERE category_id = ? AND month = ?",
    [categoryId, month]
  );
  if (!row) return null;

  const startDayRaw = await getSetting("budget_start_day");
  const startDay = (() => {
    const n = startDayRaw ? Number(startDayRaw) : 1;
    return Number.isFinite(n) && n >= 1 && n <= 28 ? n : 1;
  })();
  const { from, to } = getBudgetPeriodBounds(month, startDay);

  const rows = await db.getAllAsync<{ cur: string | null; total: number }>(
    `SELECT COALESCE(t.currency, a.currency) AS cur, SUM(t.amount) AS total
     FROM transactions t
     LEFT JOIN accounts a ON a.id = t.account_id
     WHERE t.category_id = ? AND t.type = 'expense'
       AND t.date >= ? AND t.date <= ?
     GROUP BY cur`,
    [categoryId, from, to]
  );
  const rates = convertTo != null ? await getRatesOrNull() : null;
  return {
    limitAmount: row.limitAmount,
    spent: rows.reduce(
      (acc, r) => acc + convertValue(r.total, r.cur, convertTo, rates),
      0
    ),
  };
}

/** Все бюджеты месяца с потраченными суммами по категориям */
export async function getBudgetsForMonth(
  month: string,
  convertTo?: string | null
): Promise<BudgetWithCategory[]> {
  const db = await getDb();

  const startDayRaw = await getSetting("budget_start_day");
  const startDay = (() => {
    const n = startDayRaw ? Number(startDayRaw) : 1;
    return Number.isFinite(n) && n >= 1 && n <= 28 ? n : 1;
  })();
  const { from, to } = getBudgetPeriodBounds(month, startDay);

  const budgets = await db.getAllAsync<BudgetWithCategory>(
    `SELECT b.id, b.category_id AS categoryId, b.month, b.limit_amount AS limitAmount,
            c.name  AS categoryName,
            c.emoji AS categoryEmoji,
            c.color AS categoryColor,
            0 AS spent
     FROM budgets b
     LEFT JOIN categories c ON c.id = b.category_id
     WHERE b.month = ?
     ORDER BY b.limit_amount DESC`,
    [month]
  );

  const rows = await db.getAllAsync<{
    categoryId: number;
    cur: string | null;
    total: number;
  }>(
    `SELECT t.category_id AS categoryId,
            COALESCE(t.currency, a.currency) AS cur,
            SUM(t.amount) AS total
     FROM transactions t
     LEFT JOIN accounts a ON a.id = t.account_id
     WHERE t.type = 'expense' AND t.date >= ? AND t.date <= ?
     GROUP BY t.category_id, cur`,
    [from, to]
  );

  const rates = convertTo != null ? await getRatesOrNull() : null;
  const partsByCategory = new Map<
    number,
    { currency: string | null; amount: number }[]
  >();
  for (const r of rows) {
    const list = partsByCategory.get(r.categoryId) ?? [];
    list.push({ currency: r.cur, amount: r.total });
    partsByCategory.set(r.categoryId, list);
  }

  return budgets.map((b) => {
    const parts = partsByCategory.get(b.categoryId) ?? [];
    const spent = parts.reduce(
      (acc, p) => acc + convertValue(p.amount, p.currency, convertTo, rates),
      0
    );
    return { ...b, spent };
  });
}
