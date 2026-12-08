export function detectDelimiter(text: string): string {
  const lines = text
    .replace(/^\uFEFF/, "")
    .split(/\r?\n/)
    .filter((l) => l.trim())
    .slice(0, 5);
  const counts = { ",": 0, ";": 0, "\t": 0 };
  for (const line of lines) {
    for (const ch of line) {
      if (ch in counts) counts[ch as keyof typeof counts]++;
    }
  }
  const best = Object.entries(counts).sort((a, b) => b[1] - a[1])[0];
  return best && best[1] > 0 ? best[0] : ",";
}

export function parseCsv(text: string): string[][] {
  const clean = text.replace(/^\uFEFF/, "");
  const delim = detectDelimiter(clean);
  const rows: string[][] = [];
  let row: string[] = [];
  let cur = "";
  let inQuotes = false;
  let i = 0;
  while (i < clean.length) {
    const c = clean[i];
    if (inQuotes) {
      if (c === '"') {
        if (clean[i + 1] === '"') {
          cur += '"';
          i += 2;
          continue;
        }
        inQuotes = false;
        i++;
        continue;
      }
      cur += c;
      i++;
      continue;
    }
    if (c === '"') {
      inQuotes = true;
      i++;
      continue;
    }
    if (c === delim) {
      row.push(cur);
      cur = "";
      i++;
      continue;
    }
    if (c === "\n") {
      row.push(cur);
      rows.push(row);
      row = [];
      cur = "";
      i++;
      continue;
    }
    if (c === "\r") {
      i++;
      continue;
    }
    cur += c;
    i++;
  }
  if (cur.length > 0 || row.length > 0) {
    row.push(cur);
    rows.push(row);
  }
  return rows.filter((r) => r.length > 0 && r.some((v) => v.trim() !== ""));
}

export function parseCsvDate(s: string): string | null {
  const t = s.trim().slice(0, 30);
  let m = t.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  m = t.match(/^(\d{1,2})[./](\d{1,2})[./](\d{4})/);
  if (m) {
    const d = m[1].padStart(2, "0");
    const mo = m[2].padStart(2, "0");
    return `${m[3]}-${mo}-${d}`;
  }
  return null;
}

export function parseCsvAmount(s: string): number | null {
  let t = s.trim();
  if (!t) return null;
  t = t.replace(/[−–—]/g, "-"); // ← фикс: unicode minus
  t = t.replace(/[^\d.,\-]/g, "");
  if (!t || t === "-" || t === "," || t === ".") return null;
  const lastDot = t.lastIndexOf(".");
  const lastComma = t.lastIndexOf(",");
  if (lastComma > lastDot) t = t.replace(/\./g, "").replace(",", ".");
  else t = t.replace(/,/g, "");
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}

export function extractCsvTime(s: string): string | null {
  const m = s.match(/(\d{1,2}):(\d{2})(?::(\d{2}))?/);
  if (!m) return null;
  return `${m[1].padStart(2, "0")}:${m[2]}:${m[3] ?? "00"}`;
}

export function parseCsvType(raw: string): "income" | "expense" | null {
  const v = raw.trim().toLowerCase();
  if (!v) return null;
  if (/зачислен|пополнен|приход|поступлен|доход|credit|income/.test(v))
    return "income";
  if (/списан|снят|расход|оплат|покупк|debit|expense|платеж/.test(v))
    return "expense";
  return null;
}

export type DetectedColumns = {
  dateCol?: number;
  amountCol?: number;
  typeCol?: number;
  noteCols?: number[];
};

export function detectColumns(headers: string[]): DetectedColumns {
  const lower = headers.map((h) => h.toLowerCase().trim());
  const findFirst = (p: RegExp[]): number | undefined => {
    for (let i = 0; i < lower.length; i++) {
      if (p.some((r) => r.test(lower[i]))) return i;
    }
    return undefined;
  };
  const dateCol = findFirst([/дата/, /\bdate\b/]);
  const amountCol = findFirst([/сумм/, /\bamount\b/, /стоимост/]);
  const typeCol = findFirst([/^тип/, /\btype\b/, /направлен/]);
  const noteCols: number[] = [];
  lower.forEach((h, i) => {
    if (/наимен|описан|назначен|detail|description|коммент/.test(h))
      noteCols.push(i);
    else if (/мест|place|адрес|address|контрагент|мерчант/.test(h))
      noteCols.push(i);
  });
  return {
    dateCol,
    amountCol,
    typeCol,
    noteCols: noteCols.length ? noteCols : undefined,
  };
}

export function hashImport(
  date: string,
  amount: number,
  type: string,
  note: string,
  time?: string | null
): string {
  const s = `${date}|${time ?? ""}|${amount.toFixed(2)}|${type}|${note.trim()}`;
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
}
