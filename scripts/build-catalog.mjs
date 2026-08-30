#!/usr/bin/env node
/**
 * Rebuilds the local release catalog (src/lib/catalog/data.ts) from the
 * Hot Wheels Wiki (hotwheels.fandom.com) via its MediaWiki API.
 *
 * Run this on a normal internet connection:
 *   node scripts/build-catalog.mjs
 *
 * It fetches the "Versions" table from each casting page listed in
 * scripts/catalog-castings.json and writes one catalog row per release.
 * Wiki content is CC-BY-SA (attribution: hotwheels.fandom.com and its
 * contributors); this uses the sanctioned MediaWiki API, not scraping.
 *
 * The wiki is community-edited, so table layouts vary — rows that can't be
 * parsed are skipped and reported. Re-run any time to refresh.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..");
const API = "https://hotwheels.fandom.com/api.php";

const CASTINGS = JSON.parse(
  readFileSync(join(here, "catalog-castings.json"), "utf8"),
);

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

function stripWiki(s) {
  return (s ?? "")
    .replace(/\[\[(?:[^|\]]*\|)?([^\]]+)\]\]/g, "$1") // [[A|B]] -> B
    .replace(/\{\{[^}]*\}\}/g, " ") // templates
    .replace(/<[^>]+>/g, " ") // html
    .replace(/'{2,}/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** Parse the first wikitable(s) on a page into arrays of cell strings. */
function parseTables(wikitext) {
  const tables = [];
  const re = /\{\|[\s\S]*?\n\|\}/g;
  for (const m of wikitext.match(re) ?? []) {
    const rows = [];
    for (const rawRow of m.split(/\n\|-/).slice(1)) {
      const files = [...rawRow.matchAll(/\[\[(?:File|Image):([^|\]]+)/gi)].map(
        (f) => f[1].trim(),
      );
      const cells = rawRow
        .split(/\n[|!]|\|\||!!/)
        .map((c) => c.replace(/^[-+}\s]*/, ""))
        .map((c) => c.replace(/^[^|]*\|(?![|])/, "")) // strip cell attributes
        .map(stripWiki)
        .filter((c, i, arr) => !(i === arr.length - 1 && c === "}"));
      if (cells.length > 1) rows.push(Object.assign(cells, { files }));
    }
    if (rows.length > 0) tables.push(rows);
  }
  return tables;
}

function headerIndex(headerRow, ...names) {
  const lower = headerRow.map((h) => h.toLowerCase());
  for (const name of names) {
    const i = lower.findIndex((h) => h.includes(name));
    if (i !== -1) return i;
  }
  return -1;
}

async function fetchCasting(title) {
  const url = `${API}?action=parse&page=${encodeURIComponent(title)}&prop=wikitext&format=json&formatversion=2`;
  const res = await fetch(url, {
    headers: { "User-Agent": "hot-wheels-vault-catalog/1.0 (personal app)" },
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const body = await res.json();
  return body?.parse?.wikitext ?? "";
}

function releasesFrom(title, casting, wikitext) {
  const releases = [];
  for (const rows of parseTables(wikitext)) {
    const header = rows[0];
    const iYear = headerIndex(header, "year");
    const iSeries = headerIndex(header, "series");
    const iColor = headerIndex(header, "color", "colour", "body");
    const iCol = headerIndex(header, "col #", "col#", "collector");
    if (iYear === -1 || iSeries === -1) continue; // not a versions table
    for (const row of rows.slice(1)) {
      const yearText = row[iYear] ?? "";
      const year = Number.parseInt(
        (yearText.match(/(19|20)\d{2}/) ?? [])[0] ?? "",
        10,
      );
      if (!Number.isInteger(year)) continue;
      const seriesRaw = row[iSeries] ?? "";
      const seriesNum = (seriesRaw.match(/\b(\d{1,2}\/\d{1,2})\b/) ?? [])[1];
      const series = stripWiki(seriesRaw)
        .replace(/\b\d{1,2}\/\d{1,2}\b/, "")
        .replace(/[()]/g, "")
        .trim();
      const colRaw = iCol !== -1 ? (row[iCol] ?? "") : "";
      const mainline = (colRaw.match(/\b(\d{1,3}\/\d{3})\b/) ?? [])[1];
      const collector = (colRaw.match(/\b(\d{1,3})\b/) ?? [])[1];
      const colour = iColor !== -1 ? (row[iColor] ?? "").split(/[,;]/)[0].trim() : "";
      const premium = PREMIUM_HINTS.some((h) =>
        series.toLowerCase().includes(h),
      );
      const photo = row.files?.[0];
      releases.push({
        name: casting.name ?? title,
        make: casting.make ?? null,
        category: casting.category ?? null,
        year,
        series: series || null,
        series_number: seriesNum ?? null,
        mainline_number: mainline ?? null,
        collector_number: collector ?? null,
        colour: colour || null,
        premium,
        image_url: photo
          ? `https://hotwheels.fandom.com/wiki/Special:FilePath/${encodeURIComponent(photo)}`
          : null,
        source: "hotwheels.fandom.com",
      });
    }
  }
  return releases;
}

const all = [];
const failures = [];
for (const casting of CASTINGS) {
  const title = casting.page ?? casting.name;
  try {
    const wikitext = await fetchCasting(title);
    const releases = releasesFrom(title, casting, wikitext);
    if (releases.length === 0) failures.push(`${title}: no versions table parsed`);
    all.push(...releases);
    console.log(`${title}: ${releases.length} releases`);
    await new Promise((r) => setTimeout(r, 500)); // be polite to the API
  } catch (e) {
    failures.push(`${title}: ${e.message}`);
  }
}

if (all.length === 0) {
  console.error("\nNo releases fetched — keeping the existing catalog.");
  for (const f of failures) console.error("  " + f);
  process.exit(1);
}

const out = `import type { CatalogRelease } from "./index";

/**
 * GENERATED by scripts/build-catalog.mjs — do not edit by hand.
 * Source: hotwheels.fandom.com (CC-BY-SA; content by the wiki's
 * contributors), fetched ${new Date().toISOString().slice(0, 10)}.
 */
export const CATALOG: CatalogRelease[] = ${JSON.stringify(all, null, 2)};
`;
writeFileSync(join(root, "src", "lib", "catalog", "data.ts"), out);
console.log(`\nWrote ${all.length} releases to src/lib/catalog/data.ts`);
if (failures.length) {
  console.log("Skipped:");
  for (const f of failures) console.log("  " + f);
}
