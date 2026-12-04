import { parseOfx } from "../../src/utils/ofx";
import {
  parseCsv,
  parseCsvDate,
  parseCsvAmount,
  hashImport,
} from "../../src/utils/csv";

const SGML = `OFXHEADER:100

<OFX>
<STMTTRN>
<TRNTYPE>DEBIT
<DTPOSTED>20261204120000[-3:BEL]
<TRNAMT>-25.50
<FITID>1
<NAME>COFFEE SHOP
<MEMO>утренний кофе
</STMTTRN>
</OFX>`;

// Точно так же хеши строят importCsv.ts и importOfx.ts —
// повторяем их логику, чтобы тест ловил расхождение.
function hashOfx(t: ReturnType<typeof parseOfx>[number]): string {
  const amount = Math.abs(t.amount);
  const type = t.trntype.includes("CREDIT") ? "income" : "expense";
  const note = (t.memo || t.name).trim();
  return hashImport(t.date, amount, type, note);
}

function hashCsvRow(row: string[], noteCol: number | null): string {
  const date = parseCsvDate(row[0])!;
  const amountN = parseCsvAmount(row[1])!;
  const type = amountN >= 0 ? "income" : "expense";
  const note = noteCol != null ? (row[noteCol] ?? "").trim() : "";
  return hashImport(date, Math.abs(amountN), type, note);
}

describe("дедуп OFX ↔ CSV", () => {
  it("одна операция из OFX и CSV даёт одинаковый хеш", () => {
    const ofxTx = parseOfx(SGML)[0];

    const csvRow = parseCsv("04.12.2026;-25,50;утренний кофе")[0];
    const csvH = hashCsvRow(csvRow, 2);
    const ofxH = hashOfx(ofxTx);

    expect(ofxH).toBe(csvH);
  });

  it("разные данные дают разные хеши", () => {
    const a = hashImport("2026-12-04", 25.5, "expense", "кофе");
    const b = hashImport("2026-12-05", 25.5, "expense", "кофе");
    const c = hashImport("2026-12-04", 25.51, "expense", "кофе");
    const d = hashImport("2026-12-04", 25.5, "income", "кофе");
    const e = hashImport("2026-12-04", 25.5, "expense", "чай");
    expect(new Set([a, b, c, d, e]).size).toBe(5);
  });

  it("копейки не ломают сравнение: 25.5 == 25,50 == 25.50", () => {
    const a = hashImport(
      "2026-12-04",
      Math.abs(parseCsvAmount("25,50")!),
      "expense",
      ""
    );
    const b = hashImport(
      "2026-12-04",
      Math.abs(parseCsvAmount("25.50")!),
      "expense",
      ""
    );
    expect(a).toBe(b);
  });
});
