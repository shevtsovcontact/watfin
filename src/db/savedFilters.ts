import { getSetting, setSetting } from "./settings";
import type { TxType } from "./transactions";

export type SavedFilterType = "all" | TxType | "transfer";

export interface SavedFilter {
  id: string;
  name: string;
  type: SavedFilterType;
  categoryId: number | null;
  tag: string | null;
}

const KEY = "saved_filters";
const MAX = 20;

function parse(raw: string | null): SavedFilter[] {
  if (!raw) return [];
  try {
    const arr: unknown = JSON.parse(raw);
    if (!Array.isArray(arr)) return [];
    return arr.filter((x): x is SavedFilter => {
      if (!x || typeof x !== "object") return false;
      const f = x as Record<string, unknown>;
      return (
        typeof f.id === "string" &&
        typeof f.name === "string" &&
        (f.type === "all" ||
          f.type === "expense" ||
          f.type === "income" ||
          f.type === "transfer") &&
        (f.categoryId === null || typeof f.categoryId === "number") &&
        (f.tag === null || typeof f.tag === "string")
      );
    });
  } catch {
    return [];
  }
}

export async function getSavedFilters(): Promise<SavedFilter[]> {
  return parse(await getSetting(KEY));
}

async function write(filters: SavedFilter[]): Promise<void> {
  await setSetting(KEY, JSON.stringify(filters.slice(0, MAX)));
}

export async function addSavedFilter(
  f: Omit<SavedFilter, "id">
): Promise<SavedFilter[]> {
  const list = await getSavedFilters();
  const id = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  const next = [{ ...f, id }, ...list];
  await write(next);
  return next;
}

export async function deleteSavedFilter(id: string): Promise<SavedFilter[]> {
  const list = await getSavedFilters();
  const next = list.filter((x) => x.id !== id);
  await write(next);
  return next;
}
