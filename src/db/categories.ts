import type { SQLiteDatabase } from "expo-sqlite";
import { getDb } from "./index";

export interface Category {
  id: number;
  name: string;
  type: "income" | "expense";
  icon?: string;
  color?: string;
  emoji?: string;
  is_default?: number;
}

export type CategoryType = "income" | "expense";

export const DEFAULT_CATEGORIES: Omit<Category, "id">[] = [
  // расходы
  { name: "Продукты", type: "expense", emoji: "🛒", color: "#F59E0B" },
  { name: "Транспорт", type: "expense", emoji: "🚌", color: "#3B82F6" },
  { name: "Кафе", type: "expense", emoji: "☕", color: "#8B5CF6" },
  { name: "Здоровье", type: "expense", emoji: "💊", color: "#EF4444" },
  { name: "Дом", type: "expense", emoji: "🏠", color: "#10B981" },
  { name: "Развлечения", type: "expense", emoji: "🎮", color: "#EC4899" },
  // доходы
  { name: "Зарплата", type: "income", emoji: "💼", color: "#22C55E" },
  { name: "Подарки", type: "income", emoji: "🎁", color: "#EAB308" },
  { name: "Прочее", type: "income", emoji: "✨", color: "#64748B" },
];

export async function getCategories(type: CategoryType) {
  const db = await getDb();
  return db.getAllAsync<Category>(
    "SELECT id, name, type, icon, color, emoji, is_default FROM categories WHERE type = ? ORDER BY is_default DESC, name",
    [type],
  );
}

export async function addCategory(
  name: string,
  type: CategoryType,
  emoji: string,
  color: string,
) {
  const db = await getDb();
  const result = await db.runAsync(
    "INSERT INTO categories (name, type, emoji, color, is_default) VALUES (?, ?, ?, ?, 0)",
    [name, type, emoji, color],
  );
  return result.lastInsertRowId;
}

export async function deleteCategory(id: number) {
  const db = await getDb();
  await db.withTransactionAsync(async () => {
    await db.runAsync("DELETE FROM budgets WHERE category_id = ?", [id]);
    await db.runAsync(
      "UPDATE transactions SET category_id = NULL WHERE category_id = ?",
      [id],
    );
    await db.runAsync(
      "UPDATE recurring_rules SET category_id = NULL WHERE category_id = ?",
      [id],
    );
    await db.runAsync("DELETE FROM categories WHERE id = ?", [id]);
  });
}

export async function seedDefaultCategories(db: SQLiteDatabase) {
  await db.runAsync(
    "CREATE TABLE IF NOT EXISTS app_meta (key TEXT PRIMARY KEY, value TEXT)",
  );

  const seeded = await db.getFirstAsync<{ value: string }>(
    "SELECT value FROM app_meta WHERE key = 'seeded'",
  );
  if (seeded) return;

  for (const c of DEFAULT_CATEGORIES) {
    // не вставляем, если категория с таким именем и типом уже есть
    const exists = await db.getFirstAsync<{ id: number }>(
      "SELECT id FROM categories WHERE name = ? AND type = ?",
      [c.name, c.type],
    );
    if (exists) continue;

    await db.runAsync(
      "INSERT INTO categories (name, type, emoji, color, is_default) VALUES (?, ?, ?, ?, 1)",
      [c.name, c.type, c.emoji ?? "", c.color ?? "#64748B"],
    );
  }

  await db.runAsync(
    "INSERT OR REPLACE INTO app_meta (key, value) VALUES ('seeded', '1')",
  );
}

export async function updateCategory(
  id: number,
  patch: { name: string; emoji: string; color: string },
) {
  const name = patch.name.trim();
  if (!name) throw new Error("Category name cannot be empty");
  const db = await getDb();
  await db.runAsync(
    "UPDATE categories SET name = ?, emoji = ?, color = ? WHERE id = ?",
    [name, patch.emoji, patch.color, id],
  );
}
