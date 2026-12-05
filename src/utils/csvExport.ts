import type { TransactionWithCategory } from "../db/transactions";
import type { TransferExportRow } from "../db/transfers";

const escape = (v: string | number | null | undefined): string => {
  if (v == null) return "";
  const s = String(v);
  if (/[",;\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
};

type ExportRow = {
  date: string;
  type: "income" | "expense" | "transfer";
  amount: number;
  currency: string;
  category: string;
  account: string;
  toAccount: string;
  toAmount: string;
  toCurrency: string;
  note: string;
};

export function toCsv(
  txs: TransactionWithCategory[],
  transfers: TransferExportRow[]
): string {
  const header = [
    "Date",
    "Type",
    "Amount",
    "Currency",
    "Category",
    "Account",
    "To Account",
    "To Amount",
    "To Currency",
    "Note",
  ];

  const rows: ExportRow[] = [
    ...txs.map<ExportRow>((t) => ({
      date: t.date,
      type: t.type,
      amount: t.amount,
      currency: t.currency ?? "",
      category: t.categoryName ?? "",
      account: t.accountName ?? "",
      toAccount: "",
      toAmount: "",
      toCurrency: "",
      note: t.note ?? "",
    })),
    ...transfers.map<ExportRow>((t) => ({
      date: t.date,
      type: "transfer",
      amount: t.amount,
      currency: t.currency ?? "",
      category: "",
      account: t.fromAccountName ?? "",
      toAccount: t.toAccountName ?? "",
      toAmount: (t.toAmount ?? t.amount).toFixed(2),
      toCurrency: t.toCurrency ?? "",
      note: t.note ?? "",
    })),
  ].sort((a, b) => b.date.localeCompare(a.date));

  const lines = [header.join(",")];
  for (const r of rows) {
    lines.push(
      [
        r.date,
        r.type,
        r.amount.toFixed(2),
        r.currency,
        r.category,
        r.account,
        r.toAccount,
        r.toAmount,
        r.toCurrency,
        r.note,
      ]
        .map(escape)
        .join(",")
    );
  }
  return lines.join("\n");
}
