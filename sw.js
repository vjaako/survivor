const CACHE_VERSION = "v2.0.0-demo";
const CACHE_NAME = `survivor-unicode-${CACHE_VERSION}`;

const PRECACHE_ASSETS = [
  "./",
  "./index.html",
  "./manifest.json",
  "./icons/icon.svg",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./icons/icon-maskable-512.png",
  "./src/main.js",
  "./src/menuArt.js",
  "./src/hazards.js",
  "./src/config.js",
  "./src/grid.js",
  "./src/storage.js",
  "./src/meta.js",
  "./src/compendium.js",
  "./src/particles.js",
  "./src/audio.js",
  "./src/music.js",
  "./src/sim.js",
  "./src/rng.js",
  "./src/player.js",
  "./src/enemies.js",
  "./src/waves.js",
  "./src/weapons.js",
  "./src/pickups.js",
  "./src/upgrades.js",
  "./src/bot.js",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE_ASSETS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k.startsWith("survivor-unicode-") && k !== CACHE_NAME)
            .map((k) => caches.delete(k))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") {
    self.skipWaiting();
  }
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.endsWith("/music-lab.html")) return;

  // Navigation requests (index.html): network-first for clean updates, cache fallback offline
  if (req.mode === "navigate") {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            event.waitUntil(
              caches
                .open(CACHE_NAME)
                .then((cache) => cache.put("./index.html", copy))
                .catch(() => {})
            );
          }
          return res;
        })
        .catch(() =>
          caches
            .match("./index.html")
            .then((hit) => hit || caches.match("./"))
            .then((hit) => hit || Response.error())
        )
    );
    return;
  }

  // Static game assets: cache immediately + background refresh (stale-while-revalidate)
  event.respondWith(
    caches.match(req).then((cached) => {
      const networkFetch = fetch(req)
        .then((res) => {
          if (res && res.ok && res.type === "basic") {
            const copy = res.clone();
            event.waitUntil(
              caches
                .open(CACHE_NAME)
                .then((cache) => cache.put(req, copy))
                .catch(() => {})
            );
          }
          return res;
        })
        .catch(() => cached || Response.error());

      if (cached) {
        event.waitUntil(networkFetch.catch(() => {}));
        return cached;
      }
      return networkFetch;
    })
  );
});