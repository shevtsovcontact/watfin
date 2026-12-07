import { getDb } from "./connection";
import { seedDefaultCategories } from "./categories";

/**
 * Полностью сбрасывает пользовательские данные.
 * Категории пересоздаются дефолтным набором, настройки (тема, валюта, онбординг) сохраняются.
 */
export async function resetAllData(): Promise<void> {
  const db = await getDb();
  await db.withTransactionAsync(async () => {
    await db.execAsync(`
      DELETE FROM transactions;
      DELETE FROM transfers;
      DELETE FROM budgets;
      DELETE FROM recurring_rules;
      DELETE FROM templates;
      DELETE FROM categories;
      DELETE FROM accounts;
      DELETE FROM goals;
      DELETE FROM app_meta WHERE key = 'seeded';
    `);
    await db.runAsync(
      "INSERT INTO accounts (name, icon, color, initial_balance, is_default) VALUES ('Основной', 'wallet', '#D39F3B', 0, 1)"
    );
    await seedDefaultCategories(db);
  });
}
