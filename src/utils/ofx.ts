import { parseCsvAmount } from "./csv";

export type OfxTransaction = {
  date: string; // "YYYY-MM-DD"
  amount: number;
  trntype: string; // CREDIT / DEBIT / XDD и т.п.
  name: string;
  memo: string;
};

export function parseOfxDate(s: string): string | null {
  const m = s.trim().match(/^(\d{4})(\d{2})(\d{2})/);
  if (!m) return null;
  return `${m[1]}-${m[2]}-${m[3]}`;
}

function tagValue(block: string, name: string): string {
  const m = block.match(new RegExp(`<${name}>\\s*([^<\\r\\n]*)`, "i"));
  return m ? m[1].trim() : "";
}

export function parseOfx(text: string): OfxTransaction[] {
  const clean = text.replace(/^\uFEFF/, "");
  // Блоки STMTTRN: SGML-вариант без закрывающих тегов и XML-вариант с ними
  // обрабатываются одинаково — режем по открывающему тегу, обрезаем по закрывающему.
  const blocks = clean
    .split(/<STMTTRN>/i)
    .slice(1)
    .map((b) => {
      const end = b.search(/<\/STMTTRN>/i);
      return end === -1 ? b : b.slice(0, end);
    });

  const out: OfxTransaction[] = [];
  for (const block of blocks) {
    const date = parseOfxDate(tagValue(block, "DTPOSTED"));
    if (!date) continue;
    const amount = parseCsvAmount(tagValue(block, "TRNAMT"));
    if (amount == null) continue;
    out.push({
      date,
      amount,
      trntype: tagValue(block, "TRNTYPE").toUpperCase(),
      name: tagValue(block, "NAME"),
      memo: tagValue(block, "MEMO"),
    });
  }
  return out;
}
