/** ISO timestamp for `days` days ago (baseline cutoffs for value history). */
export function cutoffISO(days: number): string {
  return new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();
}
