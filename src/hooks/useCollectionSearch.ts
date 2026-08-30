"use client";

import { useMemo } from "react";
import {
  buildDoc,
  searchDocs,
  vehicleSearchText,
  wishlistSearchText,
} from "@/lib/search";
import {
  activeWishlist,
  liveVehicles,
  ownershipFor,
} from "@/lib/store/selectors";
import { useVault } from "@/lib/store/vault";
import type { VehicleWithOwnership, WishlistItem } from "@/lib/types";

export interface SearchResults {
  vehicles: VehicleWithOwnership[];
  /** Wishlist entries not linked to a vehicle (free-standing wishes). */
  wishes: WishlistItem[];
}

/**
 * Fast, offline collection search. The token index is rebuilt only when the
 * data changes; each keystroke is a scan over in-memory docs (instant at
 * personal-collection scale).
 */
export function useCollectionSearch(query: string, limit = 40): SearchResults {
  const data = useVault((s) => s.data);

  const vehicleDocs = useMemo(
    () => liveVehicles(data).map((v) => buildDoc(v, vehicleSearchText(v))),
    [data],
  );
  const wishDocs = useMemo(
    () =>
      activeWishlist(data)
        .filter((w) => !w.vehicle_id)
        .map((w) => buildDoc(w, wishlistSearchText(w))),
    [data],
  );

  return useMemo(() => {
    if (!query.trim()) return { vehicles: [], wishes: [] };
    const vehicles = searchDocs(vehicleDocs, query, limit).map((v) =>
      ownershipFor(data, v),
    );
    const wishes = searchDocs(wishDocs, query, 10);
    return { vehicles, wishes };
  }, [query, vehicleDocs, wishDocs, data, limit]);
}
