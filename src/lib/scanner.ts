/**
 * Barcode scanning support. Uses the browser's built-in BarcodeDetector when
 * available (Chrome/Edge/Android; iOS 17+ has partial support) — no extra
 * library, so nothing to break where it's unsupported.
 *
 * Important: a Hot Wheels barcode does NOT uniquely identify a casting —
 * many cards in an assortment share a UPC. Scanning is an aid to search and
 * entry, never an automatic identification; a manual fallback always exists.
 */

interface DetectedBarcode {
  rawValue: string;
}

interface BarcodeDetectorLike {
  detect(source: CanvasImageSource): Promise<DetectedBarcode[]>;
}

type BarcodeDetectorCtor = new (options?: {
  formats?: string[];
}) => BarcodeDetectorLike;

export function isBarcodeScanningSupported(): boolean {
  return (
    typeof window !== "undefined" &&
    "BarcodeDetector" in window &&
    typeof navigator !== "undefined" &&
    Boolean(navigator.mediaDevices?.getUserMedia)
  );
}

export function createBarcodeDetector(): BarcodeDetectorLike | null {
  if (!isBarcodeScanningSupported()) return null;
  try {
    const Ctor = (window as unknown as { BarcodeDetector: BarcodeDetectorCtor })
      .BarcodeDetector;
    return new Ctor({
      formats: ["upc_a", "upc_e", "ean_13", "ean_8", "code_128"],
    });
  } catch {
    return null;
  }
}
