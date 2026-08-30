import curated from "../../../scripts/catalog-castings.json";
import { MAKES } from "../cardparse";
import {
  loadCatalogRows,
  saveCatalogMeta,
  saveCatalogRows,
  loadCatalogMeta,
} from "../db/local";
import { normalizeText } from "../normalize";
import type { CatalogRelease } from "./index";
import { resetCatalogCache } from "./index";

/**
 * In-app catalog downloader: builds the COMPLETE release database from the
 * Hot Wheels Wiki, straight from the user's device.
 *
 * 1. Discovery — enumerate every casting page (the wiki's casting
 *    categories, falling back to its master index lists), instead of any
 *    hand-picked subset.
 * 2. Crawl — fetch wikitext in batches of 50 pages per API call and parse
 *    each casting's Versions table into release rows (with photos).
 * 3. Resume — progress is saved batch-by-batch; a rerun skips pages already
 *    fetched, so an interrupted download continues where it left off.
 *
 * Content is CC-BY-SA by hotwheels.fandom.com and its contributors; access
 * is the MediaWiki API's sanctioned anonymous CORS mode (`origin=*`).
 */

const API = "https://hotwheels.fandom.com/api.php";
const BATCH_SIZE = 50;
const BATCH_DELAY_MS = 250;

/** Casting categories to try, most specific first. */
const INDEX_CATEGORIES = [
  "Category:Castings",
  "Category:Hot Wheels Castings",
  "Category:Hot Wheels by Casting",
];

/** Master index pages used when no category yields a full list. */
const INDEX_PAGES = ["List of Hot Wheels", "List of Hot Wheels Castings"];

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

interface CuratedCasting {
  name: string;
  make: string | null;
  category: string | null;
}

/** The bundled starter list — used as a last-resort crawl set. */
export const CATALOG_CASTINGS = curated as CuratedCasting[];

const CURATED_BY_NAME = new Map(CATALOG_CASTINGS.map((c) => [c.name, c]));

/** Best-effort make from the casting name (curated list wins). */
export function inferMake(name: string): string | null {
  const known = CURATED_BY_NAME.get(name);
  if (known?.make) return known.make;
  const norm = normalizeText(name);
  for (const [keyword, canonical] of MAKES) {
    if (new RegExp(`\\b${keyword}\\b`).test(norm)) return canonical;
  }
  return null;
}

// --- wikitext parsing ------------------------------------------------------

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
  casting: { name: string; make: string | null; category: string | null },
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

/** Extract candidate casting page titles from an index page's wikitext. */
export function extractIndexLinks(wikitext: string): string[] {
  const links = new Set<string>();
  for (const m of wikitext.matchAll(/\[\[([^|\]#]+)(?:\|[^\]]*)?\]\]/g)) {
    const title = m[1].trim();
    // Skip namespaced pages (File:, Category:, …) and year-list pages.
    if (title.includes(":")) continue;
    if (/^list of/i.test(title)) continue;
    if (title.length < 2 || title.length > 120) continue;
    links.add(title);
  }
  return [...links];
}

// --- API calls -------------------------------------------------------------

async function apiGet(params: Record<string, string>): Promise<unknown> {
  const search = new URLSearchParams({
    format: "json",
    formatversion: "2",
    origin: "*",
    ...params,
  });
  const res = await fetch(`${API}?${search.toString()}`);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

async function categoryMembers(category: string): Promise<string[]> {
  const titles: string[] = [];
  let cont: string | undefined;
  do {
    const body = (await apiGet({
      action: "query",
      list: "categorymembers",
      cmtitle: category,
      cmtype: "page",
      cmlimit: "500",
      ...(cont ? { cmcontinue: cont } : {}),
    })) as {
      query?: { categorymembers?: Array<{ title: string; ns: number }> };
      continue?: { cmcontinue?: string };
    };
    for (const m of body.query?.categorymembers ?? []) {
      if (m.ns === 0) titles.push(m.title);
    }
    cont = body.continue?.cmcontinue;
  } while (cont);
  return titles;
}

async function fetchWikitextSingle(page: string): Promise<string> {
  const body = (await apiGet({
    action: "parse",
    page,
    prop: "wikitext",
  })) as { parse?: { wikitext?: string } };
  return body.parse?.wikitext ?? "";
}

/** Fetch up to 50 pages' wikitext in one API call. */
async function fetchWikitextBatch(
  titles: string[],
): Promise<Array<{ title: string; wikitext: string }>> {
  const body = (await apiGet({
    action: "query",
    prop: "revisions",
    rvprop: "content",
    rvslots: "main",
    redirects: "1",
    titles: titles.join("|"),
  })) as {
    query?: {
      pages?: Array<{
        title: string;
        missing?: boolean;
        revisions?: Array<{ slots?: { main?: { content?: string } } }>;
      }>;
    };
  };
  return (body.query?.pages ?? [])
    .filter((p) => !p.missing)
    .map((p) => ({
      title: p.title,
      wikitext: p.revisions?.[0]?.slots?.main?.content ?? "",
    }));
}

/** Enumerate every casting page on the wiki. */
async function discoverCastingPages(
  onProgress?: ProgressFn,
): Promise<string[]> {
  onProgress?.(0, 0, "Finding every casting…");
  for (const category of INDEX_CATEGORIES) {
    try {
      const titles = await categoryMembers(category);
      if (titles.length > 300) return titles;
    } catch {
      // try the next source
    }
  }
  const links = new Set<string>();
  for (const page of INDEX_PAGES) {
    try {
      for (const t of extractIndexLinks(await fetchWikitextSingle(page))) {
        links.add(t);
      }
    } catch {
      // try the next source
    }
  }
  if (links.size > 300) return [...links];
  // Last resort: the curated starter list still gets a useful catalog.
  if (links.size === 0 && CATALOG_CASTINGS.length > 0) {
    return CATALOG_CASTINGS.map((c) => c.name);
  }
  return [...links];
}

// --- the update ------------------------------------------------------------

type ProgressFn = (done: number, total: number, label: string) => void;

export interface CatalogUpdateResult {
  releases: number;
  castings: number;
  discovered: number;
  skipped: number;
  failures: number;
}

export async function updateCatalogFromWiki(
  onProgress?: ProgressFn,
): Promise<CatalogUpdateResult> {
  const pages = await discoverCastingPages(onProgress);
  if (pages.length === 0) throw new Error("no casting index reachable");

  const meta = await loadCatalogMeta();
  const alreadyFetched = new Set(meta?.fetched ?? []);
  const todo = pages.filter((p) => !alreadyFetched.has(p));
  const skipped = pages.length - todo.length;

  const existing = (await loadCatalogRows<CatalogRelease>()) ?? [];
  const byName = new Map<string, CatalogRelease[]>();
  for (const r of existing) {
    byName.set(r.name, [...(byName.get(r.name) ?? []), r]);
  }

  let failures = 0;
  let done = 0;
  for (let i = 0; i < todo.length; i += BATCH_SIZE) {
    const batch = todo.slice(i, i + BATCH_SIZE);
    onProgress?.(skipped + done, pages.length, batch[0]);
    try {
      const results = await fetchWikitextBatch(batch);
      for (const { title, wikitext } of results) {
        const releases = releasesFromWikitext(
          {
            name: title,
            make: inferMake(title),
            category: CURATED_BY_NAME.get(title)?.category ?? null,
          },
          wikitext,
        );
        if (releases.length > 0) byName.set(title, releases);
      }
    } catch {
      failures += batch.length;
    }
    for (const title of batch) alreadyFetched.add(title);
    done += batch.length;

    const all = [...byName.values()].flat();
    await saveCatalogRows(all);
    await saveCatalogMeta({
      updated_at: new Date().toISOString(),
      releases: all.length,
      castings: byName.size,
      fetched: [...alreadyFetched],
      total: pages.length,
    });
    resetCatalogCache();
    await new Promise((r) => setTimeout(r, BATCH_DELAY_MS));
  }

  onProgress?.(pages.length, pages.length, "done");
  const all = [...byName.values()].flat();
  return {
    releases: all.length,
    castings: byName.size,
    discovered: pages.length,
    skipped,
    failures,
  };
}

/** Forget everything downloaded (bundled starter data remains). */
export async function clearDownloadedCatalog(): Promise<void> {
  await saveCatalogRows([]);
  await saveCatalogMeta({
    updated_at: new Date().toISOString(),
    releases: 0,
    castings: 0,
    fetched: [],
    total: 0,
  });
  resetCatalogCache();
}
