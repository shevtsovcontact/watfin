import type { TransactionWithCategory } from "../db/transactions";

const escape = (v: string | null | undefined): string => {
  if (v == null) return "";
  const s = String(v);
  if (/[",;\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
};

/**
 * CSV для Excel/Google Sheets. Разделитель — запятая.
 * UTF-8 BOM добавляет вызывающий (иначе русский Excel ломает кириллицу).
 * Сумма — с точкой (машиночитаемо); дата — YYYY-MM-DD.
 */
export function toCsv(rows: TransactionWithCategory[]): string {
  const header = [
    "Date",
    "Type",
    "Amount",
    "Currency",
    "Category",
    "Account",
    "Note",
  ];
  const lines = [header.join(",")];
  for (const r of rows) {
    lines.push(
      [
        r.date,
        r.type,
        r.amount.toFixed(2),
        r.currency ?? "",
        r.categoryName ?? "",
        r.accountName ?? "",
        r.note ?? "",
      ]
        .map(escape)
        .join(",")
    );
  }
  return lines.join("\n");
}
