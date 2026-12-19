/**
 * Folds text for comparison and sorting: lower case, no diacritics ("Svätý" → "svaty").
 * Matches what SQLite FTS5 `unicode61 remove_diacritics 2` does for search.
 */
export function foldText(text: string): string {
  return text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
}

/** Splits a search box entry into words (letters and digits only). */
export function searchWords(query: string): string[] {
  return foldText(query).match(/[\p{L}\p{N}]+/gu) ?? [];
}
