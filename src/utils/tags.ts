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
