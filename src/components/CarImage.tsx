"use client";

import { useEffect, useState } from "react";
import { loadBlob } from "@/lib/db/local";
import type { VehicleImage } from "@/lib/types";
import { CarIcon } from "./ui/Icons";

/**
 * Resolves the best available source for a vehicle photo: the locally cached
 * blob (works offline, and before upload completes) falling back to the
 * remote URL, then a placeholder. Images are lazy-loaded.
 */

const objectUrlCache = new Map<string, string>();

export function CarImage({
  image,
  alt,
  className = "",
  sizesHint,
}: {
  image: VehicleImage | null;
  alt: string;
  className?: string;
  sizesHint?: string;
}) {
  // Object URLs resolved from IndexedDB blobs, keyed by blob key.
  const [resolvedUrls, setResolvedUrls] = useState<Record<string, string>>({});

  const blobKey = image?.local_blob_key ?? null;
  useEffect(() => {
    if (!blobKey || objectUrlCache.has(blobKey)) return;
    let cancelled = false;
    void loadBlob(blobKey).then((blob) => {
      if (cancelled || !blob) return;
      const url = URL.createObjectURL(blob);
      objectUrlCache.set(blobKey, url);
      setResolvedUrls((m) => (m[blobKey] ? m : { ...m, [blobKey]: url }));
    });
    return () => {
      cancelled = true;
    };
  }, [blobKey]);

  const blobUrl = blobKey
    ? (objectUrlCache.get(blobKey) ?? resolvedUrls[blobKey] ?? null)
    : null;
  const src = blobUrl ?? image?.image_url ?? null;

  if (!src) {
    return (
      <div
        className={`flex items-center justify-center bg-surface-2 text-faint ${className}`}
        role="img"
        aria-label={`${alt} (no photo)`}
      >
        <CarIcon size={36} />
      </div>
    );
  }

  return (
    // eslint-disable-next-line @next/next/no-img-element -- sources are blob/object URLs and user uploads; next/image can't optimise them
    <img
      src={src}
      alt={alt}
      loading="lazy"
      decoding="async"
      sizes={sizesHint}
      className={`object-cover ${className}`}
    />
  );
}
