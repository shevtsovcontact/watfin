import { getDb } from "./index";
import type { TxType } from "./transactions";

export interface Template {
  id: number;
  amount: number;
  type: TxType;
  categoryId: number | null;
  note: string | null;
  sortOrder: number;
}

export async function getTemplates(): Promise<Template[]> {
  const db = await getDb();
  return db.getAllAsync<Template>(
    `SELECT id, amount, type, category_id AS categoryId, note,
            sort_order AS sortOrder
     FROM templates
     ORDER BY sort_order ASC, id ASC`,
  );
}

export async function createTemplate(
  input: Omit<Template, "id" | "sortOrder">,
): Promise<number> {
  const db = await getDb();
  const result = await db.runAsync(
    `INSERT INTO templates (amount, type, category_id, note)
     VALUES (?, ?, ?, ?)`,
    input.amount,
    input.type,
    input.categoryId,
    input.note,
  );
  return result.lastInsertRowId;
}

export async function deleteTemplate(id: number): Promise<void> {
  const db = await getDb();
  await db.runAsync("DELETE FROM templates WHERE id = ?", [id]);
}
