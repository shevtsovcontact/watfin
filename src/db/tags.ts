import { getDb } from "./connection";
import {
  extractTags,
  hasTag,
  removeTagFromNote,
  renameTagInNote,
} from "../utils/tags";

export interface TagWithCount {
  tag: string;
  count: number;
}

/**
 * Все теги из всех операций, с количеством вхождений.
 * Сортировка: по убыванию count, при равенстве — по алфавиту.
 */
export async function getAllTagsWithCount(): Promise<TagWithCount[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<{ id: number; note: string | null }>(
    "SELECT id, note FROM transactions WHERE note LIKE '%#%'"
  );
  const map = new Map<string, { tag: string; count: number }>();
  for (const r of rows) {
    for (const tag of extractTags(r.note)) {
      const key = tag.toLowerCase();
      const cur = map.get(key);
      if (cur) cur.count += 1;
      else map.set(key, { tag, count: 1 });
    }
  }
  return [...map.values()].sort(
    (a, b) => b.count - a.count || a.tag.localeCompare(b.tag, "ru")
  );
}

/** Переименовывает тег во всех операциях. Возвращает число затронутых операций. */
export async function renameTag(from: string, to: string): Promise<number> {
  const toClean = to.replace(/^#/, "").trim();
  if (!toClean || toClean.toLowerCase() === from.toLowerCase()) return 0;

  const db = await getDb();
  const rows = await db.getAllAsync<{ id: number; note: string | null }>(
    "SELECT id, note FROM transactions WHERE note LIKE '%#%'"
  );

  const updates: { id: number; note: string }[] = [];
  for (const r of rows) {
    if (!r.note || !hasTag(r.note, from)) continue;
    const next = renameTagInNote(r.note, from, toClean);
    if (next !== r.note) updates.push({ id: r.id, note: next });
  }
  if (updates.length === 0) return 0;

  await db.withTransactionAsync(async () => {
    for (const u of updates) {
      await db.runAsync("UPDATE transactions SET note = ? WHERE id = ?", [
        u.note,
        u.id,
      ]);
    }
  });
  return updates.length;
}

/** Удаляет тег из всех операций. Возвращает число затронутых операций. */
export async function deleteTag(tag: string): Promise<number> {
  const db = await getDb();
  const rows = await db.getAllAsync<{ id: number; note: string | null }>(
    "SELECT id, note FROM transactions WHERE note LIKE '%#%'"
  );

  const updates: { id: number; note: string | null }[] = [];
  for (const r of rows) {
    if (!r.note || !hasTag(r.note, tag)) continue;
    const next = removeTagFromNote(r.note, tag);
    updates.push({ id: r.id, note: next || null });
  }
  if (updates.length === 0) return 0;

  await db.withTransactionAsync(async () => {
    for (const u of updates) {
      await db.runAsync("UPDATE transactions SET note = ? WHERE id = ?", [
        u.note,
        u.id,
      ]);
    }
  });
  return updates.length;
}
