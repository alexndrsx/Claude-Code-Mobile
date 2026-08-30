"use client";

/**
 * Hash-router stand-ins for next/navigation, used only by the single-file
 * artifact preview build (preview/build.mjs aliases "next/navigation" here).
 * Routes look like "#/car/<id>?tab=x".
 */
import {
  createContext,
  useContext,
  useSyncExternalStore,
} from "react";

export interface HashLocation {
  pathname: string;
  search: string;
}

function readHash(): HashLocation {
  const raw = window.location.hash.replace(/^#/, "") || "/";
  const qIndex = raw.indexOf("?");
  if (qIndex === -1) return { pathname: raw, search: "" };
  return { pathname: raw.slice(0, qIndex), search: raw.slice(qIndex + 1) };
}

function subscribe(cb: () => void) {
  window.addEventListener("hashchange", cb);
  return () => window.removeEventListener("hashchange", cb);
}

let cached: HashLocation = { pathname: "/", search: "" };
let cachedHash: string | null = null;

function getSnapshot(): HashLocation {
  const h = window.location.hash;
  if (h !== cachedHash) {
    cachedHash = h;
    cached = readHash();
  }
  return cached;
}

export function useHashLocation(): HashLocation {
  return useSyncExternalStore(subscribe, getSnapshot, () => cached);
}

export function usePathname(): string {
  return useHashLocation().pathname;
}

export function useSearchParams(): URLSearchParams {
  const { search } = useHashLocation();
  return new URLSearchParams(search);
}

export function useRouter() {
  return {
    push(href: string) {
      window.location.hash = href;
      window.scrollTo(0, 0);
    },
    replace(href: string) {
      const url = new URL(window.location.href);
      url.hash = href;
      window.location.replace(url.toString());
      window.scrollTo(0, 0);
    },
    back() {
      window.history.back();
    },
  };
}

/** Route params provided by the preview router's pattern match. */
export const ParamsContext = createContext<Record<string, string>>({});

export function useParams<
  T extends Record<string, string> = Record<string, string>,
>(): T {
  return useContext(ParamsContext) as T;
}
