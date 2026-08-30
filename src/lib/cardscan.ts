import { parseCardText } from "./cardparse";
import { enrichFromCatalog } from "./catalog";
import type { IdentifiedCard } from "./identify";
import { compressImage, rotateImage } from "./images";
import { ocrImage } from "./ocr";

/**
 * Full free scan pipeline: compress → OCR → parse. Hot Wheels cards print
 * the series name vertically along the card edge, which a single OCR pass
 * can't read — so when the first pass finds no series, a second pass runs
 * on a 90°-rotated copy and the results are merged (first pass wins on
 * conflicts; the rotated pass only fills gaps).
 */
export async function scanCardPhoto(file: Blob): Promise<IdentifiedCard> {
  // Higher resolution than storage compression — the collector/mainline
  // numbers are tiny print that 1400px can blur away.
  const compressed = await compressImage(file, 2200);
  const first = parseCardText((await ocrImage(compressed)).text);
  if (first.series_name) return enrichFromCatalog(first);

  let second: IdentifiedCard | null = null;
  try {
    const rotated = await rotateImage(compressed);
    second = parseCardText((await ocrImage(rotated)).text);
  } catch {
    // rotation pass is best-effort
  }
  return enrichFromCatalog(second ? mergeScans(first, second) : first);
}

const CONFIDENCE_RANK = { low: 0, medium: 1, high: 2 } as const;

export function mergeScans(
  first: IdentifiedCard,
  second: IdentifiedCard,
): IdentifiedCard {
  return {
    model_name: first.model_name ?? second.model_name,
    manufacturer: first.manufacturer ?? second.manufacturer,
    release_year: first.release_year ?? second.release_year,
    series_name: first.series_name ?? second.series_name,
    collector_number: first.collector_number ?? second.collector_number,
    series_number: first.series_number ?? second.series_number,
    mainline_number: first.mainline_number ?? second.mainline_number,
    colour: first.colour ?? second.colour,
    category: first.category ?? second.category,
    reference_image: first.reference_image ?? second.reference_image,
    flags: { ...second.flags, ...first.flags },
    confidence:
      CONFIDENCE_RANK[first.confidence] >= CONFIDENCE_RANK[second.confidence]
        ? first.confidence
        : second.confidence,
  };
}
