/**
 * Search text normalisation. The goal is forgiving matching:
 *   "GT-R" ≈ "GTR", "Skyline!" ≈ "skyline", "'82 Supra" ≈ "82 supra".
 */

/** Lowercase, strip diacritics, collapse punctuation to spaces. */
export function normalizeText(input: string): string {
  return input
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[\u2018\u2019'`]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/**
 * Tokens for indexing: the normalised words plus "squashed" variants with
 * separators removed, so "gt-r" indexes both "gt r" and "gtr".
 */
export function indexTokens(input: string): string[] {
  const norm = normalizeText(input);
  if (!norm) return [];
  const words = norm.split(" ");
  const tokens = new Set<string>(words);
  // Squash the whole string and adjacent word pairs: "gt r" -> "gtr"
  if (words.length > 1) {
    tokens.add(words.join(""));
    for (let i = 0; i < words.length - 1; i++) {
      tokens.add(words[i] + words[i + 1]);
    }
  }
  return [...tokens].filter(Boolean);
}

/** Query tokens: same treatment as index tokens. */
export function queryTokens(query: string): string[] {
  const norm = normalizeText(query);
  if (!norm) return [];
  const words = norm.split(" ");
  const tokens: string[] = [...words];
  if (words.length > 1) tokens.push(words.join(""));
  return tokens.filter(Boolean);
}
