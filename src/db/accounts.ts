import { getDb } from "./connection";

export interface Account {
  id: number;
  name: string;
  icon: string | null;
  color: string | null;
  initialBalance: number;
  isDefault: number;
  currency: string; // код ISO: BYN, USD, ...
}

const SELECT = `SELECT id, name, icon, color,
                       initial_balance AS initialBalance,
                       is_default AS isDefault,
                       currency AS currency
                FROM accounts`;

export async function getAccounts(): Promise<Account[]> {
  const db = await getDb();
  return db.getAllAsync<Account>(
    `${SELECT} ORDER BY is_default DESC, name ASC`
  );
}

export async function getAccountById(id: number): Promise<Account | null> {
  const db = await getDb();
  return db.getFirstAsync<Account>(`${SELECT} WHERE id = ?`, [id]);
}

export async function getDefaultAccount(): Promise<Account> {
  const db = await getDb();
  const acc = await db.getFirstAsync<Account>(
    `${SELECT} WHERE is_default = 1 LIMIT 1`
  );
  if (acc) return acc;

  const r = await db.runAsync(
    "INSERT INTO accounts (name, icon, color, initial_balance, is_default, currency) VALUES ('Основной', 'wallet', '#D39F3B', 0, 1, 'BYN')"
  );
  return {
    id: r.lastInsertRowId,
    name: "Основной",
    icon: "wallet",
    color: "#D39F3B",
    initialBalance: 0,
    isDefault: 1,
    currency: "BYN",
  };
}

export async function addAccount(input: {
  name: string;
  icon?: string | null;
  color?: string | null;
  initialBalance?: number;
  currency?: string; // v11
}): Promise<number> {
  const db = await getDb();
  const r = await db.runAsync(
    "INSERT INTO accounts (name, icon, color, initial_balance, is_default, currency) VALUES (?, ?, ?, ?, 0, ?)",
    [
      input.name.trim(),
      input.icon ?? null,
      input.color ?? null,
      input.initialBalance ?? 0,
      input.currency ?? "BYN",
    ]
  );
  return r.lastInsertRowId;
}

export async function updateAccount(
  id: number,
  patch: {
    name?: string;
    icon?: string | null;
    color?: string | null;
    initialBalance?: number;
    currency?: string; // v11
  }
): Promise<void> {
  const db = await getDb();
  const current = await getAccountById(id);
  if (!current) throw new Error("Счёт не найден");
  await db.runAsync(
    "UPDATE accounts SET name = ?, icon = ?, color = ?, initial_balance = ?, currency = ? WHERE id = ?",
    [
      patch.name !== undefined ? patch.name.trim() : current.name,
      patch.icon !== undefined ? patch.icon : current.icon,
      patch.color !== undefined ? patch.color : current.color,
      patch.initialBalance !== undefined
        ? patch.initialBalance
        : current.initialBalance,
      patch.currency !== undefined ? patch.currency : current.currency,
      id,
    ]
  );
}

export async function setDefaultAccount(id: number): Promise<void> {
  const db = await getDb();
  await db.withTransactionAsync(async () => {
    await db.runAsync("UPDATE accounts SET is_default = 0");
    await db.runAsync("UPDATE accounts SET is_default = 1 WHERE id = ?", [id]);
  });
}

export async function deleteAccount(id: number): Promise<void> {
  const db = await getDb();
  const total = await db.getFirstAsync<{ n: number }>(
    "SELECT COUNT(*) AS n FROM accounts"
  );
  if ((total?.n ?? 0) <= 1) throw new Error("Нельзя удалить единственный счёт");
  const acc = await getAccountById(id);
  if (!acc) return;
  if (acc.isDefault === 1) {
    throw new Error(
      "Нельзя удалить счёт по умолчанию. Назначьте другой счёт по умолчанию."
    );
  }
  const fallback = await db.getFirstAsync<{ id: number }>(
    "SELECT id FROM accounts WHERE is_default = 1 AND id != ? LIMIT 1",
    [id]
  );
  if (!fallback) throw new Error("Не найден счёт по умолчанию для переноса");
  await db.withTransactionAsync(async () => {
    await db.runAsync(
      "UPDATE transactions SET account_id = ? WHERE account_id = ?",
      [fallback.id, id]
    );
    await db.runAsync(
      "UPDATE recurring_rules SET account_id = ? WHERE account_id = ?",
      [fallback.id, id]
    );
    await db.runAsync(
      "UPDATE templates SET account_id = ? WHERE account_id = ?",
      [fallback.id, id]
    );
    // Переводы с этим счётом удаляем: переносить некуда
    await db.runAsync(
      "DELETE FROM transfers WHERE from_account_id = ? OR to_account_id = ?",
      [id, id]
    );
    await db.runAsync("DELETE FROM accounts WHERE id = ?", [id]);
  });
}

/** Есть ли на счёте операции или переводы — до первой операции валюта сменяема. */
export async function accountHasOperations(id: number): Promise<boolean> {
  const db = await getDb();
  const t = await db.getFirstAsync<{ n: number }>(
    "SELECT COUNT(*) AS n FROM transactions WHERE account_id = ?",
    [id]
  );
  if ((t?.n ?? 0) > 0) return true;
  const tr = await db.getFirstAsync<{ n: number }>(
    "SELECT COUNT(*) AS n FROM transfers WHERE from_account_id = ? OR to_account_id = ?",
    [id, id]
  );
  return (tr?.n ?? 0) > 0;
}
