#!/usr/bin/env node
/**
 * Copies the on-device OCR engine (tesseract.js worker + WASM cores) and the
 * English language model from node_modules into public/ocr, so card scanning
 * is fully self-hosted: no CDN, no network at runtime, works offline once
 * cached. Runs automatically before `next dev` and `next build`.
 */
import { copyFileSync, mkdirSync, readdirSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const out = join(root, "public", "ocr");
mkdirSync(join(out, "lang"), { recursive: true });

// Worker script
copyFileSync(
  join(root, "node_modules", "tesseract.js", "dist", "worker.min.js"),
  join(out, "worker.min.js"),
);

// WASM cores — only the LSTM variants (the modern recognizer); the runtime
// picks the right one for the browser's SIMD support and fetches just that.
const coreDir = join(root, "node_modules", "tesseract.js-core");
for (const file of readdirSync(coreDir)) {
  if (file.startsWith("tesseract-core") && file.includes("lstm")) {
    copyFileSync(join(coreDir, file), join(out, file));
  }
}

// English language model (quantized "best" — good accuracy at ~3 MB)
const lang = join(
  root,
  "node_modules",
  "@tesseract.js-data",
  "eng",
  "4.0.0_best_int",
  "eng.traineddata.gz",
);
if (!existsSync(lang)) {
  console.error("Missing @tesseract.js-data/eng — run npm install");
  process.exit(1);
}
copyFileSync(lang, join(out, "lang", "eng.traineddata.gz"));
console.log("OCR assets ready in public/ocr/");
