// Offline support: everything is cached on first visit so games work without Wi-Fi.
// Bump VERSION whenever you deploy changes, so phones pick up the new files.
const VERSION = "st-v13";

const FILES = [
  "./",
  "index.html",
  "manifest.webmanifest",
  "assets/css/base.css",
  "assets/css/home.css",
  "assets/js/icons.js",
  "assets/js/qrcode.js",
  "assets/js/home.js",
  "assets/fonts/bricolage-latin.woff2",
  "assets/fonts/bricolage-latin-ext.woff2",
  "assets/fonts/bricolage-vietnamese.woff2",
  "assets/fonts/figtree-latin.woff2",
  "assets/fonts/figtree-latin-ext.woff2",
  "assets/fonts/berkshire-swash-latin.woff2",
  "assets/img/favicon.svg",
  "assets/img/icon-192.png",
  "assets/img/icon-512.png",
  "games/fake-translation/",
  "games/fake-translation/index.html",
  "games/fake-translation/game.css",
  "games/fake-translation/game.js",
  "games/fake-translation/data.js",
  "games/odd-word-out/",
  "games/odd-word-out/index.html",
  "games/odd-word-out/game.css",
  "games/odd-word-out/game.js",
  "games/odd-word-out/words.js",
  "games/odd-word-out/words-it.js",
  "games/rewind/",
  "games/rewind/index.html",
  "games/rewind/game.css",
  "games/rewind/game.js",
  "games/rewind/songs.js",
  "games/music-bingo/",
  "games/music-bingo/index.html",
  "games/music-bingo/game.css",
  "games/music-bingo/game.js",
  "games/music-bingo/data.js",
  "games/music-bingo/videos.js",
  "games/music-bingo/festive.js",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(VERSION)
      .then((cache) => cache.addAll(FILES))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// Network first, so online players always get the latest version.
// Falls back to the cache when the network is slow or gone.
self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET" || new URL(request.url).origin !== self.location.origin) return;

  event.respondWith(
    (async () => {
      const cache = await caches.open(VERSION);
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 3500);
        const fresh = await fetch(request, { signal: controller.signal, cache: "no-cache" });
        clearTimeout(timer);
        if (fresh.ok) cache.put(request, fresh.clone());
        return fresh;
      } catch {
        const cached = await cache.match(request, { ignoreSearch: true });
        if (cached) return cached;
        if (request.mode === "navigate") {
          return (await cache.match("index.html")) || Response.error();
        }
        return Response.error();
      }
    })()
  );
});
