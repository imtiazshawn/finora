/* Finora service worker.
 * Security rule: financial data is NEVER cached. Only static, non-sensitive assets
 * (framework bundles, icons, the offline page) are stored. Pages, server actions
 * and API calls always go to the network; if a navigation fails we show /offline.html. */
const VERSION = "v2";
const STATIC_CACHE = `Finora-static-${VERSION}`;
const PRECACHE = [
  "/offline.html",
  "/finora_logo.png",
  "/pwa-icons/favicon.ico",
  "/pwa-icons/apple-touch-icon.png",
  "/pwa-icons/icons/icon-192.png",
  "/pwa-icons/icons/icon-512.png",
  "/pwa-icons/icons/maskable-192.png",
  "/pwa-icons/icons/maskable-512.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(STATIC_CACHE).then((c) => c.addAll(PRECACHE)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith("Finora-") && k !== STATIC_CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return; // never touch mutations / server actions
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  if (req.mode === "navigate") {
    event.respondWith(fetch(req).catch(() => caches.match("/offline.html")));
    return;
  }

  const isStatic = url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/pwa-icons/") || url.pathname === "/finora_logo.png";
  if (isStatic) {
    event.respondWith(
      caches.match(req).then((hit) => hit || fetch(req).then((res) => {
        if (res.ok) { const copy = res.clone(); caches.open(STATIC_CACHE).then((c) => c.put(req, copy)); }
        return res;
      })),
    );
  }
  // Everything else (API, RSC payloads, user data): default network behaviour, no caching.
});
