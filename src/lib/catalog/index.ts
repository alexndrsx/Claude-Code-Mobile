import type { IdentifiedCard } from "../identify";
import { buildDoc, searchDocs, type SearchDoc } from "../search";

/**
 * Local Hot Wheels release catalog: a bundled reference database matched
 * against whatever the user typed or the scanner read, so one tap prefills
 * the full release details. Works offline, costs nothing.
 *
 * The starter dataset lives in ./data.ts. Regenerate/extend it with
 * `node scripts/build-catalog.mjs` (pulls from the Hot Wheels Wiki's
 * MediaWiki API — run it on a normal internet connection). The provider
 * shape is deliberately simple so a hosted source can replace the local
 * file later without touching the UI.
 */

export interface CatalogRelease {
  /** Casting name, e.g. "Nissan Silvia (S13)" */
  name: string;
  make: string | null;
  year: number | null;
  series: string | null;
  /** e.g. "7/10" */
  series_number: string | null;
  /** e.g. "111/250" */
  mainline_number: string | null;
  collector_number: string | null;
  colour: string | null;
  category: string | null;
  premium: boolean;
  /** Reference photo URL (populated by scripts/build-catalog.mjs). */
  image_url: string | null;
  /** Where this row came from ("starter", "hotwheels.fandom.com", …) */
  source: string;
}

let docsPromise: Promise<SearchDoc<CatalogRelease>[]> | null = null;

/** Invalidate the search index (after a wiki catalog download). */
export function resetCatalogCache(): void {
  docsPromise = null;
}

/** Bundled starter rows + downloaded wiki rows (wiki wins per casting). */
async function allRows(): Promise<CatalogRelease[]> {
  const [{ CATALOG }, { loadCatalogRows }] = await Promise.all([
    import("./data"),
    import("../db/local"),
  ]);
  const stored = (await loadCatalogRows<CatalogRelease>().catch(() => null)) ?? [];
  if (stored.length === 0) return CATALOG;
  const storedNames = new Set(stored.map((r) => r.name));
  return [...stored, ...CATALOG.filter((r) => !storedNames.has(r.name))];
}

function catalogDocs(): Promise<SearchDoc<CatalogRelease>[]> {
  if (!docsPromise) {
    docsPromise = allRows().then((rows) =>
      rows.map((r) =>
        buildDoc(
          r,
          [r.name, r.make, r.series, r.year?.toString(), r.colour]
            .filter(Boolean)
            .join(" "),
        ),
      ),
    );
  }
  return docsPromise;
}

/** Sized thumbnail for a catalog image (wiki FilePath supports ?width=). */
export function catalogThumb(url: string, width = 160): string {
  return url.includes("Special:FilePath") ? `${url}?width=${width}` : url;
}

/** Fuzzy-match catalog releases for a typed/scanned name. */
export async function searchCatalog(
  query: string,
  limit = 12,
): Promise<CatalogRelease[]> {
  if (query.trim().length < 3) return [];
  const docs = await catalogDocs();
  return searchDocs(docs, query, limit);
}

/** Map a catalog release onto the prefill shape the Add form consumes. */
export function releaseToIdentified(r: CatalogRelease): IdentifiedCard {
  return {
    model_name: r.name,
    manufacturer: r.make,
    release_year: r.year,
    series_name: r.series,
    collector_number: r.collector_number,
    series_number: r.series_number,
    mainline_number: r.mainline_number,
    colour: r.colour,
    category: r.category,
    flags: r.premium ? { is_premium: true } : { is_mainline: true },
    reference_image: r.image_url,
    confidence: "high",
  };
}

/**
 * Collapse raw matches into dropdown rows: one row per casting name. A row
 * with a single release carries it for a one-tap full fill; a multi-release
 * casting drills down (selecting it re-queries with the full name).
 */
export interface CatalogGroup {
  name: string;
  count: number;
  sample: CatalogRelease;
  release: CatalogRelease | null;
}

export function groupCatalogMatches(
  matches: CatalogRelease[],
  limit = 6,
): CatalogGroup[] {
  const groups = new Map<string, CatalogRelease[]>();
  for (const m of matches) {
    const list = groups.get(m.name);
    if (list) list.push(m);
    else groups.set(m.name, [m]);
  }
  return [...groups.entries()].slice(0, limit).map(([name, list]) => ({
    name,
    count: list.length,
    sample: list[0],
    release: list.length === 1 ? list[0] : null,
  }));
}

/**
 * Enrich a scan result from the catalog: when the scan identifies the car
 * well enough to match exactly one release (name + year/series agreeing),
 * fill the fields the scan missed. Never overwrites what the scan read.
 */
export async function enrichFromCatalog(
  scan: IdentifiedCard,
): Promise<IdentifiedCard> {
  if (!scan.model_name) return scan;
  const query = [scan.model_name, scan.release_year, scan.series_name]
    .filter(Boolean)
    .join(" ");
  const matches = await searchCatalog(query, 2);
  if (matches.length === 0) return scan;
  // Require agreement on the details the scan did read.
  const compatible = matches.filter(
    (m) =>
      (!scan.release_year || !m.year || m.year === scan.release_year) &&
      (!scan.series_name || !m.series || m.series === scan.series_name),
  );
  if (compatible.length !== 1) return scan;
  const m = compatible[0];
  return {
    ...scan,
    model_name: scan.model_name ?? m.name,
    manufacturer: scan.manufacturer ?? m.make,
    release_year: scan.release_year ?? m.year,
    series_name: scan.series_name ?? m.series,
    series_number: scan.series_number ?? m.series_number,
    mainline_number: scan.mainline_number ?? m.mainline_number,
    collector_number: scan.collector_number ?? m.collector_number,
    colour: scan.colour ?? m.colour,
    category: scan.category ?? m.category,
    reference_image: scan.reference_image ?? m.image_url,
    flags: {
      ...(m.premium ? { is_premium: true } : { is_mainline: true }),
      ...scan.flags,
    },
  };
}
