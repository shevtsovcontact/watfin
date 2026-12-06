import { getDb } from "./connection";
import { getRates } from "./rates";
import { convert } from "../utils/currencies";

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
  toAmount: number | null; // сумма зачисления в валюте получателя (новые переводы)
  fromCurrency: string | null;
  toCurrency: string | null;
}

const SELECT_WITH_ACC = `
  SELECT t.id, t.amount,
         t.to_amount AS toAmount,
         t.from_account_id AS fromAccountId,
         t.to_account_id AS toAccountId, t.note, t.date,
         a1.currency AS fromCurrency,
         a2.currency AS toCurrency,
         a1.name AS fromAccountName,
         a2.name AS toAccountName
  FROM transfers t
  LEFT JOIN accounts a1 ON a1.id = t.from_account_id
  LEFT JOIN accounts a2 ON a2.id = t.to_account_id
`;

/** Возвращает сумму зачисления в валюте счёта-получателя. */
async function computeToAmount(
  amount: number,
  fromCurrency: string,
  toCurrency: string
): Promise<number> {
  if (fromCurrency === toCurrency) return amount;
  const rates = await getRates();
  if (!rates) {
    throw new Error(
      "Курсы валют не загружены. Обновите курсы в настройках и повторите."
    );
  }
  return convert(amount, fromCurrency, toCurrency, rates.rates);
}

async function getAccountCurrencies(
  fromId: number,
  toId: number
): Promise<{ from: string; to: string }> {
  const db = await getDb();
  const rows = await db.getAllAsync<{ id: number; currency: string }>(
    "SELECT id, currency FROM accounts WHERE id IN (?, ?)",
    [fromId, toId]
  );
  const from = rows.find((r) => r.id === fromId);
  const to = rows.find((r) => r.id === toId);
  if (!from || !to) throw new Error("Счёт не найден");
  return { from: from.currency, to: to.currency };
}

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

  // ВАЛЮТЫ обоих счетов: узнаём из базы
  const { from, to } = await getAccountCurrencies(
    input.fromAccountId,
    input.toAccountId
  );

  // СУММА ЗАЧИСЛЕНИЯ в валюте получателя:
  // 10 $ в BYN-счёт → ~30.3; в счёт той же валюты → просто amount
  const toAmount = await computeToAmount(input.amount, from, to);

  const r = await db.runAsync(
    `INSERT INTO transfers (amount, from_account_id, to_account_id, note, date, to_amount)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [
      input.amount, // сумма в валюте отправителя (10)
      input.fromAccountId,
      input.toAccountId,
      input.note,
      input.date,
      toAmount, // сумма в валюте получателя (30.3)
    ]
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
  }
): Promise<void> {
  if (input.fromAccountId === input.toAccountId) {
    throw new Error("Нельзя перевести на тот же счёт");
  }
  const db = await getDb();

  // СУММА ЗАЧИСЛЕНИЯ в валюте получателя:
  // 10 $ в BYN-счёт → ~30.3; в счёт той же валюты → просто amount
  await db.runAsync(
    `UPDATE transfers
     SET amount = ?, from_account_id = ?, to_account_id = ?, note = ?, date = ?, to_amount = ?
     WHERE id = ?`,
    [
      input.amount,
      input.fromAccountId,
      input.toAccountId,
      input.note,
      input.date,
      id,
    ]
  );
}

export async function deleteTransfer(id: number): Promise<void> {
  const db = await getDb();
  await db.runAsync("DELETE FROM transfers WHERE id = ?", [id]);
}

export async function getTransferById(
  id: number
): Promise<TransferWithAccounts | null> {
  const db = await getDb();
  return db.getFirstAsync<TransferWithAccounts>(
    `${SELECT_WITH_ACC} WHERE t.id = ?`,
    [id]
  );
}

/**
 * Переводы за месяц. Если `accountId` задан — только те, где счёт является
 * отправителем ИЛИ получателем.
 */
export async function getTransfersByMonth(
  month: string,
  accountId?: number | null
): Promise<TransferWithAccounts[]> {
  const db = await getDb();
  if (accountId != null) {
    return db.getAllAsync<TransferWithAccounts>(
      `${SELECT_WITH_ACC}
       WHERE t.date LIKE ? || '%'
         AND (t.from_account_id = ? OR t.to_account_id = ?)
       ORDER BY t.date DESC, t.id DESC`,
      [month, accountId, accountId]
    );
  }
  return db.getAllAsync<TransferWithAccounts>(
    `${SELECT_WITH_ACC}
     WHERE t.date LIKE ? || '%'
     ORDER BY t.date DESC, t.id DESC`,
    [month]
  );
}

/** Последние N переводов (для главного, если нужно показывать их в списке). */
export async function getRecentTransfers(
  limit = 10,
  accountId?: number | null
): Promise<TransferWithAccounts[]> {
  const db = await getDb();
  if (accountId != null) {
    return db.getAllAsync<TransferWithAccounts>(
      `${SELECT_WITH_ACC}
       WHERE t.from_account_id = ? OR t.to_account_id = ?
       ORDER BY t.date DESC, t.id DESC
       LIMIT ?`,
      [accountId, accountId, limit]
    );
  }
  return db.getAllAsync<TransferWithAccounts>(
    `${SELECT_WITH_ACC}
     ORDER BY t.date DESC, t.id DESC
     LIMIT ?`,
    [limit]
  );
}

/**
 * Дельта баланса от переводов за месяц.
 * + если счёт — получатель, − если отправитель.
 * Для `accountId == null` — 0 (переводы не меняют общий баланс).
 */
export async function getTransferDelta(
  month: string,
  accountId?: number | null
): Promise<number> {
  if (accountId == null) return 0;
  const db = await getDb();
  const acc = await db.getFirstAsync<{ currency: string }>(
    "SELECT currency FROM accounts WHERE id = ?",
    [accountId]
  );
  if (!acc) return 0;

  const rows = await db.getAllAsync<{
    amount: number;
    to_amount: number | null;
    dir: "in" | "out";
    fromCurrency: string;
    toCurrency: string;
  }>(
    `SELECT t.amount, t.to_amount,
            CASE WHEN t.to_account_id = ? THEN 'in' ELSE 'out' END AS dir,
            a1.currency AS fromCurrency,
            a2.currency AS toCurrency
     FROM transfers t
     LEFT JOIN accounts a1 ON a1.id = t.from_account_id
     LEFT JOIN accounts a2 ON a2.id = t.to_account_id
     WHERE t.date LIKE ? || '%'
       AND (t.from_account_id = ? OR t.to_account_id = ?)`,
    [accountId, month, accountId, accountId]
  );

  const rates = (await getRates())?.rates ?? null;
  let delta = 0;
  for (const r of rows) {
    const raw = r.dir === "in" ? (r.to_amount ?? r.amount) : -r.amount;
    const cur = r.dir === "in" ? r.toCurrency : r.fromCurrency;
    if (cur === acc.currency || cur == null) {
      delta += raw;
    } else if (rates) {
      delta +=
        convert(Math.abs(raw), cur, acc.currency, rates) * (raw < 0 ? -1 : 1);
    } else {
      // курсы недоступны — не искажаем сумму, считаем как есть
      delta += raw;
    }
  }
  return delta;
}

/** Все переводы (для экспорта). */
export async function getAllTransfers(): Promise<Transfer[]> {
  const db = await getDb();
  return db.getAllAsync<Transfer>(
    `SELECT id, amount, from_account_id AS fromAccountId,
            to_account_id AS toAccountId, note, date
     FROM transfers
     ORDER BY id`
  );
}

export async function deleteTransfers(ids: number[]): Promise<void> {
  if (ids.length === 0) return;
  const db = await getDb();
  const placeholders = ids.map(() => "?").join(",");
  await db.runAsync(`DELETE FROM transfers WHERE id IN (${placeholders})`, ids);
}

export interface TransferExportRow {
  id: number;
  date: string;
  amount: number;
  currency: string | null;
  fromAccountName: string | null;
  toAccountName: string | null;
  toAmount: number | null;
  toCurrency: string | null;
  note: string | null;
}

export async function getAllTransfersForExport(): Promise<TransferExportRow[]> {
  const db = await getDb();
  return db.getAllAsync<TransferExportRow>(
    `SELECT t.id, t.date, t.amount,
            a1.currency AS currency,
            a1.name AS fromAccountName,
            a2.name AS toAccountName,
            t.to_amount AS toAmount,
            a2.currency AS toCurrency,
            t.note
     FROM transfers t
     LEFT JOIN accounts a1 ON a1.id = t.from_account_id
     LEFT JOIN accounts a2 ON a2.id = t.to_account_id
     ORDER BY t.date DESC, t.id DESC`
  );
}

export async function getTransfersByRange(
  fromYmd: string,
  toYmd: string,
  accountId?: number | null
): Promise<TransferWithAccounts[]> {
  const db = await getDb();
  const base = `${SELECT_WITH_ACC} WHERE t.date >= ? AND t.date <= ?`;
  if (accountId != null) {
    return db.getAllAsync<TransferWithAccounts>(
      `${base} AND (t.from_account_id = ? OR t.to_account_id = ?)
       ORDER BY t.date DESC, t.id DESC`,
      [fromYmd, toYmd, accountId, accountId]
    );
  }
  return db.getAllAsync<TransferWithAccounts>(
    `${base} ORDER BY t.date DESC, t.id DESC`,
    [fromYmd, toYmd]
  );
}
