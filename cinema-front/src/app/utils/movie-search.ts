/**
 * In-memory title search: partial matches anywhere in the title, ignoring case and accents.
 * Every word of the query must appear (AND, any order). Results are ranked, not just filtered:
 * title-start matches first, then word-start matches, then the rest, keeping the original order
 * inside each rank. Typo tolerance is deliberately NOT done (it would be a business rule).
 *
 * The normalized text of each item is computed once in {@link buildSearchIndex}, so a keystroke
 * only costs a few `indexOf` calls per item.
 */

/** Lowercase, accents stripped, whitespace collapsed and trimmed. */
export function normalizeText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

/** The normalized words of a query. */
export function parseQuery(query: string): string[] {
  const text = normalizeText(query);
  return text ? text.split(' ') : [];
}

export interface SearchEntry<T> {
  item: T;
  /** Normalized title. */
  text: string;
  /** Normalized words of the title (split on anything that is not a letter or digit). */
  words: string[];
}

export interface SearchIndex<T> {
  items: T[];
  entries: SearchEntry<T>[];
}

export function buildSearchIndex<T>(items: T[], getText: (item: T) => string | null | undefined): SearchIndex<T> {
  const entries = items.map(item => {
    const text = normalizeText(getText(item) ?? '');
    return { item, text, words: text.split(/[^\p{L}\p{N}]+/u).filter(Boolean) };
  });
  return { items, entries };
}

/** 0 = the title starts with the token, 1 = a word starts with it, 2 = it is somewhere inside, -1 = no match. */
function tokenRank(entry: SearchEntry<unknown>, token: string): number {
  if (entry.text.startsWith(token)) return 0;
  if (entry.words.some(w => w.startsWith(token))) return 1;
  return entry.text.includes(token) ? 2 : -1;
}

/** Items matching the query, best first. An empty query returns every item in its original order. */
export function searchIndex<T>(index: SearchIndex<T>, query: string): T[] {
  const tokens = parseQuery(query);
  if (tokens.length === 0) return index.items;

  const hits: { item: T; score: number; position: number }[] = [];
  index.entries.forEach((entry, position) => {
    let score = 0;
    for (const token of tokens) {
      const rank = tokenRank(entry, token);
      if (rank < 0) return;
      score += rank;
    }
    hits.push({ item: entry.item, score, position });
  });
  return hits.sort((a, b) => a.score - b.score || a.position - b.position).map(h => h.item);
}
