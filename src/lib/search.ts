import { indexTokens, queryTokens } from "./normalize";
import type { Vehicle, WishlistItem } from "./types";

/**
 * In-memory search over the collection. A personal collection is at most a
 * few thousand rows, so a token index scanned client-side is instant and
 * works fully offline — no external search engine needed.
 */

export interface SearchDoc<T> {
  ref: T;
  tokens: string[];
  /** Joined token string for substring fallback. */
  haystack: string;
}

export function vehicleSearchText(v: Vehicle): string {
  return [
    v.model_name,
    v.manufacturer,
    v.casting_name,
    v.series_name,
    v.collector_number,
    v.mainline_number,
    v.colour,
    v.release_year?.toString(),
    // "'82" style shorthand for years: index the 2-digit form too
    v.release_year ? String(v.release_year % 100).padStart(2, "0") : null,
    v.notes,
  ]
    .filter(Boolean)
    .join(" ");
}

export function wishlistSearchText(w: WishlistItem): string {
  return [
    w.model_name,
    w.series_name,
    w.desired_variation,
    w.release_year?.toString(),
    w.notes,
  ]
    .filter(Boolean)
    .join(" ");
}

export function buildDoc<T>(ref: T, text: string): SearchDoc<T> {
  const tokens = indexTokens(text);
  return { ref, tokens, haystack: tokens.join(" ") };
}

/**
 * Score a doc against query tokens. Every query token must match (AND),
 * where a match is a token prefix or substring. Prefix matches score higher.
 * Returns 0 when the doc doesn't match.
 */
export function scoreDoc<T>(doc: SearchDoc<T>, qTokens: string[]): number {
  if (qTokens.length === 0) return 0;
  let score = 0;
  let matched = 0;
  for (const q of qTokens) {
    let best = 0;
    for (const t of doc.tokens) {
      if (t === q) {
        best = Math.max(best, 5);
      } else if (t.startsWith(q)) {
        best = Math.max(best, 3);
      } else if (q.length >= 3 && t.includes(q)) {
        best = Math.max(best, 1);
      }
      if (best === 5) break;
    }
    if (best > 0) {
      matched++;
      score += best;
    }
  }
  // AND semantics across tokens, but let the squashed multi-word token
  // (last entry from queryTokens) fail without killing the match.
  const required = qTokens.length;
  if (matched < required) {
    const allButSquashed = qTokens.slice(0, -1);
    if (
      allButSquashed.length === 0 ||
      matched < allButSquashed.length ||
      !allMatch(doc, allButSquashed)
    ) {
      return 0;
    }
  }
  return score;
}

function allMatch<T>(doc: SearchDoc<T>, qTokens: string[]): boolean {
  return qTokens.every((q) =>
    doc.tokens.some(
      (t) => t === q || t.startsWith(q) || (q.length >= 3 && t.includes(q)),
    ),
  );
}

export function searchDocs<T>(
  docs: SearchDoc<T>[],
  query: string,
  limit = 50,
): T[] {
  const qTokens = queryTokens(query);
  if (qTokens.length === 0) return [];
  const scored: { ref: T; score: number }[] = [];
  for (const doc of docs) {
    const s = scoreDoc(doc, qTokens);
    if (s > 0) scored.push({ ref: doc.ref, score: s });
  }
  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, limit).map((s) => s.ref);
}
