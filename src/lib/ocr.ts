/**
 * On-device OCR via tesseract.js (WebAssembly). Everything runs in the
 * browser — no tokens, no server, works offline once cached.
 *
 * Two boot modes:
 *  - Normal app: engine assets are self-hosted under /ocr (see
 *    scripts/setup-ocr-assets.mjs) and loaded by URL.
 *  - Single-file preview (artifact): the whole engine — worker, WASM core,
 *    language model — is embedded in the page as `window.__HWV_OCR__`, and
 *    assembled into a blob worker whose fetch/importScripts are patched to
 *    serve the embedded bytes. No network at all.
 */
import type { Worker as TesseractWorker } from "tesseract.js";

/** All payloads are base64 so the host page carries no code-like patterns. */
export interface OcrBundle {
  workerB64: string;
  coreB64: string;
  langB64: string;
}

function b64ToBytes(b64: string): Uint8Array {
  const s = atob(b64);
  const bytes = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) bytes[i] = s.charCodeAt(i);
  return bytes;
}

declare global {
  interface Window {
    __HWV_OCR__?: OcrBundle;
  }
}

export function ocrBundleAvailable(): boolean {
  return typeof window !== "undefined" && Boolean(window.__HWV_OCR__);
}

/**
 * Runs first inside the inline worker: serve the embedded language model to
 * the worker's fetch, and no-op the core importScripts (the core source is
 * concatenated into the worker blob just after this patch).
 */
const WORKER_PATCH = `;(function(){
  var realFetch = self.fetch ? self.fetch.bind(self) : null;
  self.fetch = function(input) {
    var u = String((input && input.url) || input);
    if (u.indexOf("traineddata") !== -1) {
      var s = atob(self.__HWV_LANG_B64);
      var bin = new Uint8Array(s.length);
      for (var i = 0; i < s.length; i++) bin[i] = s.charCodeAt(i);
      return Promise.resolve(new Response(bin.buffer, { status: 200 }));
    }
    return realFetch
      ? realFetch.apply(null, arguments)
      : Promise.reject(new Error("fetch unavailable"));
  };
  var realImport = self.importScripts ? self.importScripts.bind(self) : null;
  self.importScripts = function() {
    var keep = [];
    for (var i = 0; i < arguments.length; i++) {
      var u = String(arguments[i]);
      if (u.indexOf("tesseract-core") === -1) keep.push(u);
    }
    if (keep.length && realImport) realImport.apply(null, keep);
  };
})();
`;

let workerPromise: Promise<TesseractWorker> | null = null;

function getWorker(): Promise<TesseractWorker> {
  if (!workerPromise) {
    workerPromise = (async () => {
      const { createWorker } = await import("tesseract.js");
      const bundle = typeof window !== "undefined" ? window.__HWV_OCR__ : undefined;
      if (bundle) {
        const blob = new Blob(
          [
            "self.__HWV_LANG_B64=",
            JSON.stringify(bundle.langB64),
            ";\n",
            WORKER_PATCH,
            b64ToBytes(bundle.coreB64) as BlobPart,
            "\n",
            b64ToBytes(bundle.workerB64) as BlobPart,
          ],
          { type: "text/javascript" },
        );
        return createWorker("eng", 1, {
          workerPath: URL.createObjectURL(blob),
          workerBlobURL: false,
          corePath: "embedded-core",
          langPath: "embedded-lang",
          cacheMethod: "none",
        });
      }
      return createWorker("eng", 1, {
        workerPath: "/ocr/worker.min.js",
        corePath: "/ocr",
        langPath: "/ocr/lang",
      });
    })().catch((e) => {
      workerPromise = null; // allow retry after a failed load
      throw e;
    });
  }
  return workerPromise;
}

export interface OcrResult {
  text: string;
  /** Tesseract's mean word confidence, 0-100. */
  confidence: number;
}

export async function ocrImage(image: Blob): Promise<OcrResult> {
  const worker = await getWorker();
  const { data } = await worker.recognize(image);
  return { text: data.text ?? "", confidence: data.confidence ?? 0 };
}
