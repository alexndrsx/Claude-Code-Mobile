import { compressImage } from "./images";
import { getSupabase } from "./supabase/client";
import type { SpecialFlag } from "./types";

/**
 * AI card identification. The client sends a compressed photo to our own
 * /api/identify route (the Anthropic API key never leaves the server); the
 * route returns the fields read off the card. Identification is an aid —
 * results prefill the Add form for the user to confirm, never auto-save.
 */

export interface IdentifiedCard {
  model_name: string | null;
  manufacturer: string | null;
  release_year: number | null;
  series_name: string | null;
  collector_number: string | null;
  series_number: string | null;
  mainline_number: string | null;
  colour: string | null;
  category: string | null;
  flags: Partial<Record<SpecialFlag, boolean>>;
  /** Catalog reference photo, when a release was matched. */
  reference_image?: string | null;
  confidence: "high" | "medium" | "low";
}

const FLAG_KEYS: SpecialFlag[] = [
  "is_mainline",
  "is_premium",
  "is_treasure_hunt",
  "is_super_treasure_hunt",
  "is_chase",
  "is_zamac",
  "is_rlc",
  "is_error",
  "is_custom",
];

/** Coerce an untrusted server/model payload into a safe IdentifiedCard. */
export function sanitizeIdentified(raw: unknown): IdentifiedCard {
  const obj = (raw ?? {}) as Record<string, unknown>;
  const str = (v: unknown): string | null =>
    typeof v === "string" && v.trim() ? v.trim().slice(0, 200) : null;
  const yearNum =
    typeof obj.release_year === "number"
      ? obj.release_year
      : typeof obj.release_year === "string"
        ? Number.parseInt(obj.release_year, 10)
        : NaN;
  const flagsIn = (obj.flags ?? {}) as Record<string, unknown>;
  const flags: Partial<Record<SpecialFlag, boolean>> = {};
  for (const key of FLAG_KEYS) {
    if (flagsIn[key] === true) flags[key] = true;
  }
  const confidence =
    obj.confidence === "high" || obj.confidence === "low"
      ? obj.confidence
      : "medium";
  return {
    model_name: str(obj.model_name),
    manufacturer: str(obj.manufacturer),
    release_year:
      Number.isInteger(yearNum) && yearNum >= 1968 && yearNum <= 2100
        ? yearNum
        : null,
    series_name: str(obj.series_name),
    collector_number: str(obj.collector_number),
    series_number: str(obj.series_number),
    mainline_number: str(obj.mainline_number),
    colour: str(obj.colour),
    category: str(obj.category),
    flags,
    confidence,
  };
}

async function authHeader(): Promise<Record<string, string>> {
  const supabase = getSupabase();
  if (!supabase) return {};
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  return token ? { Authorization: `Bearer ${token}` } : {};
}

/** Whether the server has an Anthropic key configured. Cached per session. */
let enabledCache: boolean | null = null;

export async function identifyEnabled(): Promise<boolean> {
  if (enabledCache !== null) return enabledCache;
  try {
    const res = await fetch("/api/identify", { method: "GET" });
    const body = (await res.json()) as { enabled?: boolean };
    enabledCache = Boolean(body.enabled);
  } catch {
    enabledCache = false;
  }
  return enabledCache;
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = reader.result as string;
      resolve(dataUrl.slice(dataUrl.indexOf(",") + 1));
    };
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

export async function identifyCardPhoto(
  file: File | Blob,
): Promise<IdentifiedCard> {
  const compressed = await compressImage(file);
  const base64 = await blobToBase64(compressed);
  const res = await fetch("/api/identify", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(await authHeader()),
    },
    body: JSON.stringify({
      image: base64,
      media_type: compressed.type || "image/jpeg",
    }),
  });
  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as {
      error?: string;
    } | null;
    throw new Error(body?.error ?? `Identification failed (${res.status})`);
  }
  return sanitizeIdentified(await res.json());
}
