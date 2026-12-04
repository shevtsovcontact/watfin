import { getDb } from "./index";

export interface Transfer {
  id: number;
  amount: number;
  fromAccountId: number;
  toAccountId: number;
  note: string | null;
  date: string;
}

export interface TransferWithAccounts extends Transfer {
  fromAccountName: string | null;
  toAccountName: string | null;
}

const SELECT_WITH_ACC = `
  SELECT t.id, t.amount, t.from_account_id AS fromAccountId,
         t.to_account_id AS toAccountId, t.note, t.date,
         a1.name AS fromAccountName,
         a2.name AS toAccountName
  FROM transfers t
  LEFT JOIN accounts a1 ON a1.id = t.from_account_id
  LEFT JOIN accounts a2 ON a2.id = t.to_account_id
`;

export async function addTransfer(input: {
  amount: number;
  fromAccountId: number;
  toAccountId: number;
  note: string | null;
  date: string;
}): Promise<number> {
  if (input.fromAccountId === input.toAccountId) {
    throw new Error("Нельзя перевести на тот же счёт");
  }
  if (!(input.amount > 0)) {
    throw new Error("Сумма должна быть больше нуля");
  }
  const db = await getDb();
  const r = await db.runAsync(
    `INSERT INTO transfers (amount, from_account_id, to_account_id, note, date)
     VALUES (?, ?, ?, ?, ?)`,
    [
      input.amount,
      input.fromAccountId,
      input.toAccountId,
      input.note,
      input.date,
    ],
  );
  return r.lastInsertRowId;
}

export async function updateTransfer(
  id: number,
  input: {
    amount: number;
    fromAccountId: number;
    toAccountId: number;
    note: string | null;
    date: string;
  },
): Promise<void> {
  if (input.fromAccountId === input.toAccountId) {
    throw new Error("Нельзя перевести на тот же счёт");
  }
  const db = await getDb();
  await db.runAsync(
    `UPDATE transfers
     SET amount = ?, from_account_id = ?, to_account_id = ?, note = ?, date = ?
     WHERE id = ?`,
    [
      input.amount,
      input.fromAccountId,
      input.toAccountId,
      input.note,
      input.date,
      id,
    ],
  );
}

export async function deleteTransfer(id: number): Promise<void> {
  const db = await getDb();
  await db.runAsync("DELETE FROM transfers WHERE id = ?", [id]);
}

export async function getTransferById(
  id: number,
): Promise<TransferWithAccounts | null> {
  const db = await getDb();
  return db.getFirstAsync<TransferWithAccounts>(
    `${SELECT_WITH_ACC} WHERE t.id = ?`,
    [id],
  );
}

/**
 * Переводы за месяц. Если `accountId` задан — только те, где счёт является
 * отправителем ИЛИ получателем.
 */
export async function getTransfersByMonth(
  month: string,
  accountId?: number | null,
): Promise<TransferWithAccounts[]> {
  const db = await getDb();
  if (accountId != null) {
    return db.getAllAsync<TransferWithAccounts>(
      `${SELECT_WITH_ACC}
       WHERE t.date LIKE ? || '%'
         AND (t.from_account_id = ? OR t.to_account_id = ?)
       ORDER BY t.date DESC, t.id DESC`,
      [month, accountId, accountId],
    );
  }
  return db.getAllAsync<TransferWithAccounts>(
    `${SELECT_WITH_ACC}
     WHERE t.date LIKE ? || '%'
     ORDER BY t.date DESC, t.id DESC`,
    [month],
  );
}

/** Последние N переводов (для главного, если нужно показывать их в списке). */
export async function getRecentTransfers(
  limit = 10,
  accountId?: number | null,
): Promise<TransferWithAccounts[]> {
  const db = await getDb();
  if (accountId != null) {
    return db.getAllAsync<TransferWithAccounts>(
      `${SELECT_WITH_ACC}
       WHERE t.from_account_id = ? OR t.to_account_id = ?
       ORDER BY t.date DESC, t.id DESC
       LIMIT ?`,
      [accountId, accountId, limit],
    );
  }
  return db.getAllAsync<TransferWithAccounts>(
    `${SELECT_WITH_ACC}
     ORDER BY t.date DESC, t.id DESC
     LIMIT ?`,
    [limit],
  );
}

/**
 * Дельта баланса от переводов за месяц.
 * + если счёт — получатель, − если отправитель.
 * Для `accountId == null` — 0 (переводы не меняют общий баланс).
 */
export async function getTransferDelta(
  month: string,
  accountId?: number | null,
): Promise<number> {
  if (accountId == null) return 0;
  const db = await getDb();
  const row = await db.getFirstAsync<{ delta: number | null }>(
    `SELECT COALESCE(SUM(
              CASE
                WHEN to_account_id = ? THEN amount
                WHEN from_account_id = ? THEN -amount
                ELSE 0
              END
            ), 0) AS delta
     FROM transfers
     WHERE date LIKE ? || '%'`,
    [accountId, accountId, month],
  );
  return row?.delta ?? 0;
}

/** Все переводы (для экспорта). */
export async function getAllTransfers(): Promise<Transfer[]> {
  const db = await getDb();
  return db.getAllAsync<Transfer>(
    `SELECT id, amount, from_account_id AS fromAccountId,
            to_account_id AS toAccountId, note, date
     FROM transfers
     ORDER BY id`,
  );
}

export async function deleteTransfers(ids: number[]): Promise<void> {
  if (ids.length === 0) return;
  const db = await getDb();
  const placeholders = ids.map(() => "?").join(",");
  await db.runAsync(`DELETE FROM transfers WHERE id IN (${placeholders})`, ids);
}
