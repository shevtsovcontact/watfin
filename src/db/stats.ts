import { getDb } from "./connection";

export interface AppStats {
  transactions: number;
  transfers: number;
  categories: number;
  budgets: number;
  rules: number;
  templates: number;
  dbBytes: number;
}

export async function getAppStats(): Promise<AppStats> {
  const db = await getDb();
  const [tx, tr, cat, bud, rec, tpl, meta] = await Promise.all([
    db.getFirstAsync<{ n: number }>("SELECT COUNT(*) AS n FROM transactions"),
    db.getFirstAsync<{ n: number }>("SELECT COUNT(*) AS n FROM transfers"),
    db.getFirstAsync<{ n: number }>("SELECT COUNT(*) AS n FROM categories"),
    db.getFirstAsync<{ n: number }>("SELECT COUNT(*) AS n FROM budgets"),
    db.getFirstAsync<{ n: number }>(
      "SELECT COUNT(*) AS n FROM recurring_rules"
    ),
    db.getFirstAsync<{ n: number }>("SELECT COUNT(*) AS n FROM templates"),
    db.getFirstAsync<{ n: number }>(
      "SELECT page_count * page_size AS n FROM pragma_page_count(), pragma_page_size()"
    ),
  ]);
  return {
    transactions: tx?.n ?? 0,
    transfers: tr?.n ?? 0,
    categories: cat?.n ?? 0,
    budgets: bud?.n ?? 0,
    rules: rec?.n ?? 0,
    templates: tpl?.n ?? 0,
    dbBytes: meta?.n ?? 0,
  };
}
