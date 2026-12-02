import { getDb, DB_VERSION } from "./index";
import type { Category } from "./categories";
import type { Transaction } from "./transactions";

export type BackupPayload = {
  app: "watfin";
  schemaVersion: number;
  exportedAt: string;
  categories: Category[];
  transactions: Transaction[];
  meta: Record<string, string>;
};

export async function exportBackup(): Promise<BackupPayload> {
  const db = await getDb();

  const categories = await db.getAllAsync<Category>(
    "SELECT id, name, type, icon, color, emoji, is_default FROM categories ORDER BY id",
  );
  const transactions = await db.getAllAsync<Transaction>(
    "SELECT id, amount, type, category_id AS categoryId, note, date FROM transactions ORDER BY id",
  );
  const metaRows = await db.getAllAsync<{ key: string; value: string }>(
    "SELECT key, value FROM app_meta",
  );

  const meta: Record<string, string> = {};
  for (const row of metaRows) meta[row.key] = row.value;

  return {
    app: "watfin",
    schemaVersion: DB_VERSION,
    exportedAt: new Date().toISOString(),
    categories,
    transactions,
    meta,
  };
}

export async function importBackup(
  payload: BackupPayload,
): Promise<{ categories: number; transactions: number }> {
  if (!payload || payload.app !== "watfin") {
    throw new Error("Файл не от watfin");
  }
  if (typeof payload.schemaVersion !== "number") {
    throw new Error("Повреждённый файл: нет schemaVersion");
  }
  if (payload.schemaVersion > DB_VERSION) {
    throw new Error(
      `Файл создан в более новой версии приложения (schema ${payload.schemaVersion}, у нас ${DB_VERSION}). Обнови приложение.`,
    );
  }
  if (
    !Array.isArray(payload.categories) ||
    !Array.isArray(payload.transactions)
  ) {
    throw new Error("Повреждённый файл: нет массивов categories/transactions");
  }

  const db = await getDb();

  await db.withTransactionAsync(async () => {
    await db.execAsync(
      "DELETE FROM transactions; DELETE FROM categories; DELETE FROM app_meta;",
    );

    for (const c of payload.categories) {
      await db.runAsync(
        "INSERT INTO categories (id, name, type, icon, color, emoji, is_default) VALUES (?, ?, ?, ?, ?, ?, ?)",
        c.id,
        c.name,
        c.type,
        c.icon ?? null,
        c.color ?? null,
        c.emoji ?? null,
        c.is_default ?? 0,
      );
    }

    for (const t of payload.transactions) {
      await db.runAsync(
        "INSERT INTO transactions (id, amount, type, category_id, note, date) VALUES (?, ?, ?, ?, ?, ?)",
        t.id,
        t.amount,
        t.type,
        t.categoryId ?? null,
        t.note ?? null,
        t.date,
      );
    }

    if (payload.meta && typeof payload.meta === "object") {
      for (const [key, value] of Object.entries(payload.meta)) {
        if (typeof value !== "string") continue;
        await db.runAsync(
          "INSERT OR REPLACE INTO app_meta (key, value) VALUES (?, ?)",
          [key, value],
        );
      }
    }

    // принудительно seeded=1, чтобы после импорта не засеялись дефолтные категории
    await db.runAsync(
      "INSERT OR REPLACE INTO app_meta (key, value) VALUES ('seeded', '1')",
    );
  });

  return {
    categories: payload.categories.length,
    transactions: payload.transactions.length,
  };
}
