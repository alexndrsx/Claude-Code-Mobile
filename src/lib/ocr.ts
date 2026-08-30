/**
 * On-device OCR via tesseract.js (WebAssembly). Everything runs in the
 * browser — no tokens, no server, works offline once the assets (~6 MB,
 * self-hosted under /ocr) have been cached. The engine is loaded lazily on
 * first use and reused afterwards.
 */
import type { Worker as TesseractWorker } from "tesseract.js";

let workerPromise: Promise<TesseractWorker> | null = null;

function getWorker(): Promise<TesseractWorker> {
  if (!workerPromise) {
    workerPromise = (async () => {
      const { createWorker } = await import("tesseract.js");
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
