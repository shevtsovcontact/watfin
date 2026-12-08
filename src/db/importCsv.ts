import { getDb } from "./index";
import { getDefaultAccount } from "./accounts";
import {
  parseCsvAmount,
  parseCsvDate,
  parseCsvType,
  extractCsvTime,
  hashImport,
} from "../utils/csv";

export type ImportTypeMode = "sign" | "all_expense" | "all_income" | "column";

export type ImportMapping = {
  dateCol: number;
  amountCol: number;
  noteCols: number[];
  typeCol: number | null;
  typeMode: ImportTypeMode;
  expenseCategoryId: number | null;
  incomeCategoryId: number | null;
};

export type ImportResult = {
  added: number;
  skipped: number;
  errors: number;
  sampleErrors: string[];
};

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
  const sampleErrors: string[] = [];

  await db.withTransactionAsync(async () => {
    for (let r = 0; r < rows.length; r++) {
      const row = rows[r];
      const rawDate = row[mapping.dateCol] ?? "";
      const date = parseCsvDate(rawDate);
      const time = extractCsvTime(rawDate);
      const amountN = parseCsvAmount(row[mapping.amountCol] ?? "");
      if (!date || amountN == null) {
        errors++;
        if (sampleErrors.length < 3) {
          sampleErrors.push(
            `Строка ${r + 1}: date="${row[mapping.dateCol] ?? ""}" amount="${row[mapping.amountCol] ?? ""}"`
          );
        }
        continue;
      }

      let type: "income" | "expense" = "expense";
      const amount = Math.abs(amountN);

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
        case "column":
          type = parseCsvType(row[mapping.typeCol ?? -1] ?? "") ?? "expense";
          break;
      }

      const note = mapping.noteCols
        .map((i) => (row[i] ?? "").trim())
        .filter(Boolean)
        .join(" · ");

      const h = hashImport(date, amount, type, note, time);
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

  return { added, skipped, errors, sampleErrors };
}
