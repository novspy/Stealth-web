importScripts("./assets/version.js");

const scope = new URL(self.registration.scope);
const cachePrefix = `stealth-motion:${scope.pathname}:`;
const cacheName = `${cachePrefix}${globalThis.STEALTH_VERSION}`;
const entryUrl = new URL("index.html", scope).href;
const required = [
  "index.html",
  "assets/styles.css",
  "assets/version.js",
  "assets/app.js",
  "assets/input.js",
  "assets/ball-run.js",
  "assets/moto-ride.js",
  "assets/boat-ride.js",
  "assets/ski-resort.js",
  "assets/ski-render.js",
  "assets/ski-avatar.js",
  "assets/ski-traffic.js",
  "assets/audio.js",
  "assets/moto-cover.webp",
  "assets/moto-scenery.webp",
  "assets/boat-cover.webp",
  "assets/boat-scenery.webp",
  "assets/ski-cover.webp",
  "assets/ski-summit.webp",
  "assets/ski-forest.webp",
  "assets/ski-snow.webp",
  "assets/ski-pine.webp",
  "assets/ski-birch.webp",
  "assets/ski-mugo.webp",
  "assets/ski-gear-board.webp",
  "assets/ski-gear-skis.webp",
  "assets/ski-board-downhill.webp",
  "assets/ski-rider-board.webp",
  "assets/ski-rider-skis.webp",
  "assets/ski-queue-board.webp",
  "assets/ski-queue-skis.webp",
  "assets/ski-traffic.webp",
  "assets/ski-traffic-carve.webp",
  "manifest.webmanifest",
].map((path) => new URL(path, scope).href);
const optional = [
  "assets/icon-180.png",
  "assets/icon-192.png",
  "assets/icon-512.png",
  "assets/track-hero.webp",
].map((path) => new URL(path, scope).href);
const assets = new Set([...required, ...optional]);

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(cacheName);
    await cache.addAll(required.map((url) => new Request(url, { cache: "reload" })));
    await Promise.allSettled(optional.map((url) => cache.add(new Request(url, { cache: "reload" }))));
  })());
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((key) => key.startsWith(cachePrefix) && key !== cacheName)
      .map((key) => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;

  const url = new URL(event.request.url);
  url.search = "";
  const target = event.request.mode === "navigate" && url.href === scope.href ? entryUrl : url.href;
  if (!assets.has(target)) return;

  event.respondWith((async () => {
    const cache = await caches.open(cacheName);
    const saved = await cache.match(target);
    if (saved) return saved;

    const response = await fetch(event.request);
    if (response.ok) await cache.put(target, response.clone());
    return response;
  })());
});
