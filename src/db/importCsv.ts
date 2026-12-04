import { getDb } from "./connection";
import { getDefaultAccount } from "./accounts";
import { parseCsvAmount, parseCsvDate, hashImport } from "../utils/csv";

export type ImportTypeMode = "sign" | "all_expense" | "all_income" | "column";

export type ImportMapping = {
  dateCol: number;
  amountCol: number;
  noteCol: number | null;
  typeCol: number | null;
  typeMode: ImportTypeMode;
  expenseCategoryId: number | null;
  incomeCategoryId: number | null;
};

export type ImportResult = { added: number; skipped: number; errors: number };

export async function importCsvRows(
  rows: string[][],
  mapping: ImportMapping,
  accountId?: number | null
): Promise<ImportResult> {
  const db = await getDb();
  let acc = accountId;
  if (acc == null) acc = (await getDefaultAccount()).id;

  let added = 0,
    skipped = 0,
    errors = 0;

  await db.withTransactionAsync(async () => {
    for (const row of rows) {
      const date = parseCsvDate(row[mapping.dateCol] ?? "");
      const amountN = parseCsvAmount(row[mapping.amountCol] ?? "");
      if (!date || amountN == null) {
        errors++;
        continue;
      }

      let type: "income" | "expense" = "expense";
      let amount = Math.abs(amountN);

      switch (mapping.typeMode) {
        case "sign":
          type = amountN >= 0 ? "income" : "expense";
          break;
        case "all_expense":
          type = "expense";
          break;
        case "all_income":
          type = "income";
          break;
        case "column": {
          const raw = (row[mapping.typeCol ?? -1] ?? "").toLowerCase();
          type =
            raw.includes("доход") ||
            raw.includes("income") ||
            raw === "+" ||
            raw === "credit"
              ? "income"
              : "expense";
          break;
        }
      }

      const note =
        mapping.noteCol != null ? (row[mapping.noteCol] ?? "").trim() : "";
      const h = hashImport(date, amount, type, note);
      const categoryId =
        type === "income"
          ? mapping.incomeCategoryId
          : mapping.expenseCategoryId;

      const res = await db.runAsync(
        `INSERT OR IGNORE INTO transactions
     (amount, type, category_id, note, date, account_id, receipt_uri, import_hash)
   VALUES (?, ?, ?, ?, ?, ?, NULL, ?)`,
        [amount, type, categoryId, note || null, date, acc, h]
      );
      if (res.changes > 0) added++;
      else skipped++;
    }
  });

  return { added, skipped, errors };
}
