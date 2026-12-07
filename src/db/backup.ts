import { getDb } from "./connection";
import { DB_VERSION } from "./index";
import type { Category } from "./categories";
import type { Transaction } from "./transactions";
import type { Account } from "./accounts";
import type { Transfer } from "./transfers";
import type { Goal } from "./goals";

export type BackupPayload = {
  app: "watfin";
  schemaVersion: number;
  exportedAt: string;
  accounts?: Account[];
  transfers?: Transfer[];
  goals?: Goal[];
  categories: Category[];
  transactions: Transaction[];
  meta: Record<string, string>;
};

export async function exportBackup(): Promise<BackupPayload> {
  const db = await getDb();

  const categories = await db.getAllAsync<Category>(
    "SELECT id, name, type, icon, color, emoji, is_default FROM categories ORDER BY id"
  );
  const accounts = await db.getAllAsync<Account>(
    "SELECT id, name, icon, color, initial_balance AS initialBalance, is_default AS isDefault FROM accounts ORDER BY id"
  );
  const transfers = await db.getAllAsync<Transfer>(
    "SELECT id, amount, from_account_id AS fromAccountId, to_account_id AS toAccountId, note, date FROM transfers ORDER BY id"
  );
  const goals = await db.getAllAsync<Goal>(
    `SELECT id, name, target_amount AS targetAmount, saved_amount AS savedAmount,
            currency, icon, color, deadline,
            is_completed AS isCompleted, created_at AS createdAt
     FROM goals ORDER BY id`
  );
  const transactions = await db.getAllAsync<Transaction>(
    "SELECT id, amount, type, category_id AS categoryId, account_id AS accountId, note, date FROM transactions ORDER BY id"
  );
  const metaRows = await db.getAllAsync<{ key: string; value: string }>(
    "SELECT key, value FROM app_meta"
  );

  const meta: Record<string, string> = {};
  for (const row of metaRows) meta[row.key] = row.value;

  return {
    app: "watfin",
    schemaVersion: DB_VERSION,
    exportedAt: new Date().toISOString(),
    accounts,
    transfers,
    goals,
    categories,
    transactions,
    meta,
  };
}

export async function importBackup(
  payload: BackupPayload
): Promise<{ categories: number; transactions: number }> {
  if (!payload || payload.app !== "watfin") {
    throw new Error("Файл не от watfin");
  }
  if (typeof payload.schemaVersion !== "number") {
    throw new Error("Повреждённый файл: нет schemaVersion");
  }
  if (payload.schemaVersion > DB_VERSION) {
    throw new Error(
      `Файл создан в более новой версии приложения (schema ${payload.schemaVersion}, у нас ${DB_VERSION}). Обнови приложение.`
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
      `DELETE FROM transactions;
       DELETE FROM budgets;
       DELETE FROM recurring_rules;
       DELETE FROM templates;
       DELETE FROM transfers;
       DELETE FROM goals;
       DELETE FROM categories;
       DELETE FROM accounts;
       DELETE FROM app_meta;`
    );

    const payloadAccounts = Array.isArray(payload.accounts)
      ? payload.accounts
      : [];
    let defaultAccountId: number;
    if (payloadAccounts.length === 0) {
      const r = await db.runAsync(
        "INSERT INTO accounts (name, icon, color, initial_balance, is_default) VALUES ('Основной', 'wallet', '#D39F3B', 0, 1)"
      );
      defaultAccountId = r.lastInsertRowId;
    } else {
      for (const a of payloadAccounts) {
        await db.runAsync(
          "INSERT INTO accounts (id, name, icon, color, initial_balance, is_default) VALUES (?, ?, ?, ?, ?, ?)",
          [
            a.id,
            a.name,
            a.icon ?? null,
            a.color ?? null,
            a.initialBalance ?? 0,
            a.isDefault ?? 0,
          ]
        );
      }
      const def =
        payloadAccounts.find((a) => a.isDefault === 1) ?? payloadAccounts[0];
      defaultAccountId = def.id;
    }

    const payloadGoals = Array.isArray(payload.goals) ? payload.goals : [];
    for (const g of payloadGoals) {
      await db.runAsync(
        `INSERT INTO goals
           (id, name, target_amount, saved_amount, currency, icon, color, deadline, is_completed)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          g.id,
          g.name,
          g.targetAmount,
          g.savedAmount ?? 0,
          g.currency,
          g.icon ?? null,
          g.color ?? null,
          g.deadline ?? null,
          g.isCompleted ?? 0,
        ]
      );
    }

    for (const c of payload.categories) {
      await db.runAsync(
        "INSERT INTO categories (id, name, type, icon, color, emoji, is_default) VALUES (?, ?, ?, ?, ?, ?, ?)",
        c.id,
        c.name,
        c.type,
        c.icon ?? null,
        c.color ?? null,
        c.emoji ?? null,
        c.is_default ?? 0
      );
    }

    const payloadTransfers = Array.isArray(payload.transfers)
      ? payload.transfers
      : [];
    for (const tr of payloadTransfers) {
      // защита от битых ссылок: пропускаем, если счёта нет
      const fromOk = await db.getFirstAsync<{ id: number }>(
        "SELECT id FROM accounts WHERE id = ?",
        [tr.fromAccountId]
      );
      const toOk = await db.getFirstAsync<{ id: number }>(
        "SELECT id FROM accounts WHERE id = ?",
        [tr.toAccountId]
      );
      if (!fromOk || !toOk || tr.fromAccountId === tr.toAccountId) continue;
      await db.runAsync(
        `INSERT INTO transfers (id, amount, from_account_id, to_account_id, note, date)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [
          tr.id,
          tr.amount,
          tr.fromAccountId,
          tr.toAccountId,
          tr.note ?? null,
          tr.date,
        ]
      );
    }

    for (const t of payload.transactions) {
      await db.runAsync(
        "INSERT INTO transactions (id, amount, type, category_id, note, date, account_id) VALUES (?, ?, ?, ?, ?, ?, ?)",
        [
          t.id,
          t.amount,
          t.type,
          t.categoryId ?? null,
          t.note ?? null,
          t.date,
          t.accountId ?? defaultAccountId,
        ]
      );
    }

    if (payload.meta && typeof payload.meta === "object") {
      for (const [key, value] of Object.entries(payload.meta)) {
        if (typeof value !== "string") continue;
        await db.runAsync(
          "INSERT OR REPLACE INTO app_meta (key, value) VALUES (?, ?)",
          [key, value]
        );
      }
    }

    // принудительно seeded=1, чтобы после импорта не засеялись дефолтные категории
    await db.runAsync(
      "INSERT OR REPLACE INTO app_meta (key, value) VALUES ('seeded', '1')"
    );
  });

  return {
    categories: payload.categories.length,
    transactions: payload.transactions.length,
  };
}
