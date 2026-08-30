import castings from "../../../scripts/catalog-castings.json";
import { loadCatalogRows, saveCatalogMeta, saveCatalogRows } from "../db/local";
import type { CatalogRelease } from "./index";
import { resetCatalogCache } from "./index";

/**
 * In-app catalog updater: fetches each casting's release table (and photos)
 * from the Hot Wheels Wiki's MediaWiki API, straight from the user's device
 * — no scripts, no server. Content is CC-BY-SA by the wiki's contributors
 * (hotwheels.fandom.com); `origin=*` uses the API's sanctioned anonymous
 * CORS mode. Downloaded rows are stored in IndexedDB and merged over the
 * bundled starter set.
 */

const API = "https://hotwheels.fandom.com/api.php";

const PREMIUM_HINTS = [
  "car culture",
  "boulevard",
  "team transport",
  "fast & furious",
  "pop culture",
  "premium",
  "real riders",
  "vintage racing",
  "red line club",
  "rlc",
];

interface CastingRef {
  name: string;
  make: string | null;
  category: string | null;
  page?: string;
}

export const CATALOG_CASTINGS = castings as CastingRef[];

function stripWiki(s: string): string {
  return (s ?? "")
    .replace(/\[\[(?:[^|\]]*\|)?([^\]]+)\]\]/g, "$1")
    .replace(/\{\{[^}]*\}\}/g, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/'{2,}/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

interface WikiRow {
  cells: string[];
  files: string[];
}

function parseTables(wikitext: string): WikiRow[][] {
  const tables: WikiRow[][] = [];
  for (const m of wikitext.match(/\{\|[\s\S]*?\n\|\}/g) ?? []) {
    const rows: WikiRow[] = [];
    for (const rawRow of m.split(/\n\|-/).slice(1)) {
      const files = [...rawRow.matchAll(/\[\[(?:File|Image):([^|\]]+)/gi)].map(
        (f) => f[1].trim(),
      );
      const cells = rawRow
        .split(/\n[|!]|\|\||!!/)
        .map((cell) => cell.replace(/^[-+}\s]*/, ""))
        .map((cell) => cell.replace(/^[^|]*\|(?![|])/, ""))
        .map(stripWiki)
        .filter((cell, i, arr) => !(i === arr.length - 1 && cell === "}"));
      if (cells.length > 1) rows.push({ cells, files });
    }
    if (rows.length > 0) tables.push(rows);
  }
  return tables;
}

function headerIndex(header: string[], ...names: string[]): number {
  const lower = header.map((h) => h.toLowerCase());
  for (const name of names) {
    const i = lower.findIndex((h) => h.includes(name));
    if (i !== -1) return i;
  }
  return -1;
}

export function releasesFromWikitext(
  casting: CastingRef,
  wikitext: string,
): CatalogRelease[] {
  const releases: CatalogRelease[] = [];
  for (const rows of parseTables(wikitext)) {
    const header = rows[0].cells;
    const iYear = headerIndex(header, "year");
    const iSeries = headerIndex(header, "series");
    const iColor = headerIndex(header, "color", "colour", "body");
    const iCol = headerIndex(header, "col #", "col#", "collector");
    if (iYear === -1 || iSeries === -1) continue;
    for (const { cells, files } of rows.slice(1)) {
      const year = Number.parseInt(
        (cells[iYear]?.match(/(19|20)\d{2}/) ?? [])[0] ?? "",
        10,
      );
      if (!Number.isInteger(year)) continue;
      const seriesRaw = cells[iSeries] ?? "";
      const seriesNum = (seriesRaw.match(/\b(\d{1,2}\/\d{1,2})\b/) ?? [])[1];
      const series = seriesRaw
        .replace(/\b\d{1,2}\/\d{1,2}\b/, "")
        .replace(/[()]/g, "")
        .trim();
      const colRaw = iCol !== -1 ? (cells[iCol] ?? "") : "";
      const mainline = (colRaw.match(/\b(\d{1,3}\/\d{3})\b/) ?? [])[1];
      const collector = (colRaw.match(/\b(\d{1,3})\b/) ?? [])[1];
      const colour =
        iColor !== -1 ? (cells[iColor] ?? "").split(/[,;]/)[0].trim() : "";
      releases.push({
        name: casting.name,
        make: casting.make,
        category: casting.category,
        year,
        series: series || null,
        series_number: seriesNum ?? null,
        mainline_number: mainline ?? null,
        collector_number: collector ?? null,
        colour: colour || null,
        premium: PREMIUM_HINTS.some((h) => series.toLowerCase().includes(h)),
        image_url: files[0]
          ? `https://hotwheels.fandom.com/wiki/Special:FilePath/${encodeURIComponent(files[0])}`
          : null,
        source: "hotwheels.fandom.com",
      });
    }
  }
  return releases;
}

async function fetchWikitext(page: string): Promise<string> {
  const url = `${API}?action=parse&page=${encodeURIComponent(page)}&prop=wikitext&format=json&formatversion=2&origin=*`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const body = (await res.json()) as {
    parse?: { wikitext?: string };
  };
  return body.parse?.wikitext ?? "";
}

export interface CatalogUpdateResult {
  releases: number;
  castings: number;
  failures: string[];
}

/**
 * Download the full catalog. Progress is saved casting-by-casting, so an
 * interrupted run keeps what it fetched. Sequential + politely spaced.
 */
export async function updateCatalogFromWiki(
  onProgress?: (done: number, total: number, name: string) => void,
): Promise<CatalogUpdateResult> {
  const total = CATALOG_CASTINGS.length;
  const failures: string[] = [];
  const existing = (await loadCatalogRows<CatalogRelease>()) ?? [];
  const byName = new Map<string, CatalogRelease[]>();
  for (const r of existing) {
    byName.set(r.name, [...(byName.get(r.name) ?? []), r]);
  }

  let done = 0;
  for (const casting of CATALOG_CASTINGS) {
    onProgress?.(done, total, casting.name);
    try {
      const wikitext = await fetchWikitext(casting.page ?? casting.name);
      const releases = releasesFromWikitext(casting, wikitext);
      if (releases.length > 0) {
        byName.set(casting.name, releases);
        await saveCatalogRows([...byName.values()].flat());
        resetCatalogCache();
      } else {
        failures.push(casting.name);
      }
    } catch {
      failures.push(casting.name);
    }
    done++;
    await new Promise((r) => setTimeout(r, 300));
  }
  onProgress?.(total, total, "done");
  const all = [...byName.values()].flat();
  await saveCatalogRows(all);
  await saveCatalogMeta({
    updated_at: new Date().toISOString(),
    releases: all.length,
  });
  resetCatalogCache();
  return {
    releases: all.length,
    castings: byName.size,
    failures,
  };
}
