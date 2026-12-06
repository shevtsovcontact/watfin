const TAG_REGEX = /#([\p{L}\p{N}_]+)/gu;

/** Возвращает уникальные теги в порядке появления, с сохранением исходного регистра. */
export function extractTags(note: string | null | undefined): string[] {
  if (!note) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const match of note.matchAll(TAG_REGEX)) {
    const raw = match[1];
    const key = raw.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      out.push(raw);
    }
  }
  return out;
}

export function hasTag(note: string | null | undefined, tag: string): boolean {
  if (!note) return false;
  const target = tag.toLowerCase();
  for (const match of note.matchAll(TAG_REGEX)) {
    if (match[1].toLowerCase() === target) return true;
  }
  return false;
}

/** Экранирует строку для использования внутри RegExp. */
const escapeRegex = (s: string): string =>
  s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * Заменяет `#from` на `#to` во всей заметке (регистронезависимо, только целые теги).
 * `#работа` не тронет `#работа1`.
 */
export function renameTagInNote(
  note: string,
  from: string,
  to: string
): string {
  const re = new RegExp(`#${escapeRegex(from)}(?![\\p{L}\\p{N}_])`, "giu");
  return note.replace(re, `#${to}`);
}

/**
 * Удаляет `#tag` из заметки (все вхождения), нормализует пробелы.
 * Возвращает `""`, если от заметки ничего не осталось.
 */
export function removeTagFromNote(note: string, tag: string): string {
  const re = new RegExp(`#${escapeRegex(tag)}(?![\\p{L}\\p{N}_])`, "giu");
  return note.replace(re, "").replace(/\s+/g, " ").trim();
}

export type NotePart =
  | { type: "text"; value: string }
  | { type: "tag"; value: string };

/** Разбивает заметку на текст и теги для тапабельного рендера. */
export function splitNoteByTags(note: string | null | undefined): NotePart[] {
  if (!note) return [];
  const parts: NotePart[] = [];
  let lastIndex = 0;
  for (const match of note.matchAll(/#([\p{L}\p{N}_]+)/gu)) {
    const idx = match.index ?? 0;
    if (idx > lastIndex) {
      parts.push({ type: "text", value: note.slice(lastIndex, idx) });
    }
    parts.push({ type: "tag", value: match[1] });
    lastIndex = idx + match[0].length;
  }
  if (lastIndex < note.length) {
    parts.push({ type: "text", value: note.slice(lastIndex) });
  }
  return parts;
}
