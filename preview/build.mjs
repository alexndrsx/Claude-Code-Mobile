#!/usr/bin/env node
/**
 * Builds the app into ONE self-contained HTML file (preview/dist/), suitable
 * for publishing as a Claude Artifact or opening straight from disk.
 *
 * It bundles the real pages/components/store with esbuild, swapping
 * next/link and next/navigation for a tiny hash router, and compiles the
 * Tailwind CSS with the Tailwind CLI. Supabase env vars are absent, so the
 * preview always runs in local-only mode (IndexedDB on the device).
 *
 * Run: node preview/build.mjs
 */
import { execFileSync } from "node:child_process";
import { build } from "esbuild";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..");
const dist = join(here, "dist");
mkdirSync(dist, { recursive: true });

// 1. CSS via Tailwind CLI (scans the repo for class names).
execFileSync(
  "npx",
  [
    "@tailwindcss/cli",
    "-i",
    join(here, "preview.css"),
    "-o",
    join(dist, "preview.css"),
    "--minify",
  ],
  { cwd: root, stdio: "inherit" },
);
const css = readFileSync(join(dist, "preview.css"), "utf8");

// 2. JS via esbuild.
const result = await build({
  entryPoints: [join(here, "main.tsx")],
  bundle: true,
  minify: true,
  charset: "ascii",
  format: "iife",
  jsx: "automatic",
  write: false,
  absWorkingDir: root,
  alias: {
    "next/navigation": join(here, "shims", "navigation.tsx"),
    "next/link": join(here, "shims", "link.tsx"),
    "@": join(root, "src"),
  },
  define: {
    "process.env.NODE_ENV": '"production"',
    "process.env.NEXT_PUBLIC_SUPABASE_URL": "undefined",
    "process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY": "undefined",
    "process.env.NEXT_PUBLIC_PREVIEW_BUILD": '"1"',
  },
  logLevel: "info",
});
const js = result.outputFiles[0].text.replace(/<\/script/gi, "<\\/script");

// 3. Embed the on-device OCR engine so card scanning works even in the
//    single-file build: worker + single-file WASM core + language model.
//    lib/ocr.ts assembles these into a blob worker at runtime.
// Everything ships base64 so the page body contains no code-like patterns
// from the embedded engine; lib/ocr.ts decodes at runtime.
const b64 = (p) => readFileSync(p).toString("base64");
const ocrBundle = {
  workerB64: b64(
    join(root, "node_modules", "tesseract.js", "dist", "worker.min.js"),
  ),
  coreB64: b64(
    join(
      root,
      "node_modules",
      "tesseract.js-core",
      "tesseract-core-simd-lstm.wasm.js",
    ),
  ),
  langB64: b64(
    join(
      root,
      "node_modules",
      "@tesseract.js-data",
      "eng",
      "4.0.0_best_int",
      "eng.traineddata.gz",
    ),
  ),
};
const ocrScript = `window.__HWV_OCR__=${JSON.stringify(ocrBundle)};`;

// 4. Assemble the single HTML file.
const html = `<meta charset="utf-8">
<title>Hot Wheels Vault</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Barlow:wght@400;500;600;700&family=Barlow+Condensed:wght@500;600;700&display=swap">
<style>
${css}
</style>
<div id="root"></div>
<script>
${ocrScript}
</script>
<script>
${js}
</script>
`;

const out = join(dist, "hot-wheels-vault.html");
writeFileSync(out, html);
console.log(`\nWrote ${out} (${(html.length / 1024).toFixed(0)} KB)`);
