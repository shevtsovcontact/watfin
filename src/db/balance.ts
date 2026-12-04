import { getAccounts, type Account } from "./accounts";
import { getAccountBalance } from "./transactions";
import { getRatesOrRefresh } from "./rates";
import { convert } from "../utils/currencies";

export interface AccountBalanceRow {
  account: Account;
  balance: number; // в валюте счёта
  converted: number | null; // в валюте отображения; null — курса нет
}

export interface BalanceSummary {
  rows: AccountBalanceRow[];
  total: number; // сумма converted; счета без курса в total не входят
  incomplete: number; // сколько счетов не удалось пересчитать
}

/**
 * Балансы всех счетов + сводный итог в валюте отображения.
 * Если сети нет и кэша курсов нет — converted останется null у счетов
 * в чужой валюте, а total будет неполным (это честнее, чем сложить
 * рубли с долларами).
 */
export async function getBalanceSummary(
  displayCode: string
): Promise<BalanceSummary> {
  const accounts = await getAccounts();
  const ratesInfo = await getRatesOrRefresh();
  const rates = ratesInfo?.rates ?? {};

  const rows: AccountBalanceRow[] = [];
  let total = 0;
  let incomplete = 0;

  for (const account of accounts) {
    const balance = await getAccountBalance(account.id);
    let converted: number | null = null;
    if (account.currency === displayCode) {
      converted = balance;
    } else {
      try {
        converted = convert(balance, account.currency, displayCode, rates);
      } catch {
        converted = null;
      }
    }
    if (converted === null) {
      incomplete += 1;
    } else {
      total += converted;
    }
    rows.push({ account, balance, converted });
  }

  return { rows, total, incomplete };
}

import { getDb } from "./index"; // добавь к существующим импортам, если его нет

export interface ConvertedTotals {
  income: number;
  expense: number;
  incomplete: number; // сколько валют не удалось пересчитать (нет курса)
}

/** Итоги месяца по всем счетам, пересчитанные в валюту отображения. */
export async function getMonthTotalsConverted(
  month: string,
  displayCode: string
): Promise<ConvertedTotals> {
  const db = await getDb();
  const ratesInfo = await getRatesOrRefresh();
  const rates = ratesInfo?.rates ?? {};

  const rows = await db.getAllAsync<{
    currency: string;
    type: "income" | "expense";
    total: number;
  }>(
    `SELECT a.currency AS currency, t.type AS type, SUM(t.amount) AS total
     FROM transactions t
     JOIN accounts a ON a.id = t.account_id
     WHERE t.date LIKE ? || '%'
     GROUP BY a.currency, t.type`,
    [month]
  );

  let income = 0;
  let expense = 0;
  let incomplete = 0;

  for (const r of rows) {
    let v: number | null;
    if (r.currency === displayCode) {
      v = r.total;
    } else {
      try {
        v = convert(r.total, r.currency, displayCode, rates);
      } catch {
        v = null; // нет курса — эту валюту в свод не включаем
      }
    }
    if (v === null) incomplete += 1;
    else if (r.type === "income") income += v;
    else expense += v;
  }

  return { income, expense, incomplete };
}
