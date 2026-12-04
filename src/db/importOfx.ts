import { getDb } from "./connection";
import { getDefaultAccount } from "./accounts";
import { hashImport } from "../utils/csv";
import type { OfxTransaction } from "../utils/ofx";

export type OfxImportResult = {
  added: number;
  skipped: number;
  errors: number;
};

export type OfxImportOptions = {
  accountId?: number | null;
  expenseCategoryId?: number | null;
  incomeCategoryId?: number | null;
};

export async function importOfxTransactions(
  txs: OfxTransaction[],
  opts: OfxImportOptions = {}
): Promise<OfxImportResult> {
  const db = await getDb();
  let acc = opts.accountId;
  if (acc == null) acc = (await getDefaultAccount()).id;

  let added = 0,
    skipped = 0,
    errors = 0;

  await db.withTransactionAsync(async () => {
    for (const t of txs) {
      const amount = Math.abs(t.amount);
      if (!t.date || !Number.isFinite(amount)) {
        errors++;
        continue;
      }

      let type: "income" | "expense";
      if (t.trntype.includes("CREDIT")) type = "income";
      else if (t.trntype.includes("DEBIT")) type = "expense";
      else type = t.amount >= 0 ? "income" : "expense";

      const note = (t.memo || t.name).trim();
      const categoryId =
        type === "income"
          ? (opts.incomeCategoryId ?? null)
          : (opts.expenseCategoryId ?? null);

      const h = hashImport(t.date, amount, type, note);
      const res = await db.runAsync(
        `INSERT OR IGNORE INTO transactions
           (amount, type, category_id, note, date, account_id, receipt_uri, import_hash)
         VALUES (?, ?, ?, ?, ?, ?, NULL, ?)`,
        [amount, type, categoryId, note || null, t.date, acc, h]
      );
      if (res.changes > 0) added++;
      else skipped++;
    }
  });

  return { added, skipped, errors };
}
