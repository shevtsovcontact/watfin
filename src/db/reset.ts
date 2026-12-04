import { getDb } from "./index";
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
      DELETE FROM budgets;
      DELETE FROM recurring_rules;
      DELETE FROM templates;
      DELETE FROM categories;
      DELETE FROM app_meta WHERE key = 'seeded';
    `);
    await seedDefaultCategories(db);
  });
}
