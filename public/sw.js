/*
 * Hot Wheels Vault service worker.
 *
 * Strategy (kept deliberately simple and understandable):
 *  - App shell (navigations): network-first with a cached fallback, so the
 *    app still opens with no reception. Collection data itself lives in
 *    IndexedDB, not here.
 *  - Build assets (/_next/static): cache-first — they're content-hashed.
 *  - Images (Supabase storage): stale-while-revalidate with a size cap.
 */

const VERSION = "hwv-v1";
const SHELL_CACHE = `${VERSION}-shell`;
const STATIC_CACHE = `${VERSION}-static`;
const IMAGE_CACHE = `${VERSION}-images`;
const IMAGE_CACHE_LIMIT = 300;

const SHELL_ROUTES = [
  "/",
  "/collection",
  "/add",
  "/wishlist",
  "/search",
  "/shop",
  "/settings",
  "/stats",
  "/market",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(SHELL_CACHE)
      .then((cache) => cache.addAll(SHELL_ROUTES))
      .catch(() => {})
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => !k.startsWith(VERSION))
            .map((k) => caches.delete(k)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

async function trimCache(cacheName, limit) {
  const cache = await caches.open(cacheName);
  const keys = await cache.keys();
  if (keys.length > limit) {
    await cache.delete(keys[0]);
    return trimCache(cacheName, limit);
  }
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);

  // Never intercept Supabase API/auth traffic.
  if (url.hostname.endsWith(".supabase.co") && !url.pathname.includes("/storage/")) {
    return;
  }

  // Navigations: network-first, fall back to cached shell.
  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request)
        .then((response) => {
          const copy = response.clone();
          caches
            .open(SHELL_CACHE)
            .then((cache) => cache.put(request, copy))
            .catch(() => {});
          return response;
        })
        .catch(async () => {
          const cached = await caches.match(request);
          if (cached) return cached;
          const shell = await caches.match("/");
          return (
            shell ||
            new Response("Offline", { status: 503, statusText: "Offline" })
          );
        }),
    );
    return;
  }

  // Hashed build assets + the OCR engine (large, effectively immutable):
  // cache-first so card scanning works offline after the first use.
  if (
    url.origin === self.location.origin &&
    (url.pathname.startsWith("/_next/static/") ||
      url.pathname.startsWith("/ocr/"))
  ) {
    event.respondWith(
      caches.match(request).then(
        (cached) =>
          cached ||
          fetch(request).then((response) => {
            const copy = response.clone();
            caches
              .open(STATIC_CACHE)
              .then((cache) => cache.put(request, copy))
              .catch(() => {});
            return response;
          }),
      ),
    );
    return;
  }

  // Images (own icons + Supabase storage): stale-while-revalidate.
  if (
    request.destination === "image" ||
    url.pathname.includes("/storage/v1/object/")
  ) {
    event.respondWith(
      caches.match(request).then((cached) => {
        const network = fetch(request)
          .then((response) => {
            if (response.ok) {
              const copy = response.clone();
              caches.open(IMAGE_CACHE).then((cache) => {
                cache.put(request, copy).catch(() => {});
                trimCache(IMAGE_CACHE, IMAGE_CACHE_LIMIT);
              });
            }
            return response;
          })
          .catch(() => cached);
        return cached || network;
      }),
    );
  }
});
