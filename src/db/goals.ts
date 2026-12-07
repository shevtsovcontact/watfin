import { getDb } from "./connection";

export interface Goal {
  id: number;
  name: string;
  targetAmount: number;
  savedAmount: number;
  currency: string;
  icon: string | null;
  color: string | null;
  deadline: string | null;
  isCompleted: number;
  createdAt: string;
}

const SELECT = `SELECT id, name,
                       target_amount AS targetAmount,
                       saved_amount  AS savedAmount,
                       currency, icon, color, deadline,
                       is_completed  AS isCompleted,
                       created_at    AS createdAt
                FROM goals`;

export async function getGoals(): Promise<Goal[]> {
  const db = await getDb();
  return db.getAllAsync<Goal>(
    `${SELECT} ORDER BY is_completed ASC, created_at ASC`
  );
}

export async function getGoalById(id: number): Promise<Goal | null> {
  const db = await getDb();
  return db.getFirstAsync<Goal>(`${SELECT} WHERE id = ?`, [id]);
}

export async function addGoal(input: {
  name: string;
  targetAmount: number;
  currency: string;
  icon: string | null;
  color: string | null;
  deadline: string | null;
}): Promise<number> {
  if (!(input.targetAmount > 0)) throw new Error("Цель должна быть > 0");
  const db = await getDb();
  const r = await db.runAsync(
    `INSERT INTO goals (name, target_amount, saved_amount, currency, icon, color, deadline)
     VALUES (?, ?, 0, ?, ?, ?, ?)`,
    [
      input.name.trim(),
      input.targetAmount,
      input.currency,
      input.icon,
      input.color,
      input.deadline,
    ]
  );
  return r.lastInsertRowId;
}

export async function updateGoal(
  id: number,
  patch: {
    name?: string;
    targetAmount?: number;
    icon?: string | null;
    color?: string | null;
    deadline?: string | null;
  }
): Promise<void> {
  const db = await getDb();
  const cur = await getGoalById(id);
  if (!cur) throw new Error("Цель не найдена");
  await db.runAsync(
    `UPDATE goals
     SET name = ?, target_amount = ?, icon = ?, color = ?, deadline = ?
     WHERE id = ?`,
    [
      patch.name !== undefined ? patch.name.trim() : cur.name,
      patch.targetAmount !== undefined ? patch.targetAmount : cur.targetAmount,
      patch.icon !== undefined ? patch.icon : cur.icon,
      patch.color !== undefined ? patch.color : cur.color,
      patch.deadline !== undefined ? patch.deadline : cur.deadline,
      id,
    ]
  );
}

export async function deleteGoal(id: number): Promise<void> {
  const db = await getDb();
  await db.runAsync("DELETE FROM goals WHERE id = ?", [id]);
}

/** Пополнить / снять. amount > 0 = пополнить, < 0 = снять. */
export async function adjustGoal(id: number, amount: number): Promise<void> {
  const db = await getDb();
  const cur = await getGoalById(id);
  if (!cur) throw new Error("Цель не найдена");
  const nextSaved = Math.max(0, cur.savedAmount + amount);
  const nextCompleted = nextSaved >= cur.targetAmount ? 1 : 0;
  await db.runAsync(
    "UPDATE goals SET saved_amount = ?, is_completed = ? WHERE id = ?",
    [nextSaved, nextCompleted, id]
  );
}

/** Первая незавершённая цель (по порядку created_at). Для главного. */
export async function getActiveGoal(): Promise<Goal | null> {
  const db = await getDb();
  return db.getFirstAsync<Goal>(
    `${SELECT} WHERE is_completed = 0 ORDER BY created_at ASC LIMIT 1`
  );
}
