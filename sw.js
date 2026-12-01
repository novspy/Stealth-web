importScripts("./assets/version.js");

const scope = new URL(self.registration.scope);
const cachePrefix = `stealth-motion:${scope.pathname}:`;
const version = globalThis.STEALTH_VERSION;
const cacheName = `${cachePrefix}${version}`;
const entryUrl = new URL("index.html", scope).href;
const versionUrl = new URL("assets/version.js", scope).href;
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

async function downloadRequired(url) {
  const response = await fetch(url === entryUrl ? scope.href : url, {
    cache: "reload", redirect: "error",
  });
  if (!response.ok) throw new Error(`无法下载离线资源：${url}`);
  if (url === entryUrl) {
    const html = await response.clone().text();
    if (!html.includes('id="game-list"') || !html.includes('id="offline-status"')) {
      throw new Error("体感训练场首页尚未加载");
    }
  } else if (/html/i.test(response.headers.get("Content-Type") || "")) {
    throw new Error(`离线资源返回了网页：${url}`);
  }
  return response;
}

async function missingRequired(cache) {
  const urls = new Set((await cache.keys()).map((request) => request.url));
  return required.filter((url) => !urls.has(url));
}

let pendingDownload;
function prepareRequired(cache) {
  if (!pendingDownload) {
    pendingDownload = (async () => {
      const missing = await missingRequired(cache);
      if (!missing.length) return;
      const revision = await downloadRequired(versionUrl);
      const script = await revision.clone().text();
      if (script.match(/\bSTEALTH_VERSION\s*=\s*["']([^"']+)["']/)?.[1] !== version) {
        throw new Error("离线资源版本已变化");
      }
      const results = await Promise.allSettled(missing.map(async (url) => {
        const response = url === versionUrl ? revision : await downloadRequired(url);
        await cache.put(url, response);
      }));
      const failure = results.find((result) => result.status === "rejected");
      if (failure) throw failure.reason;
    })().finally(() => { pendingDownload = undefined; });
  }
  return pendingDownload;
}

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(cacheName);
    await prepareRequired(cache);
    await Promise.allSettled(optional.map((url) => cache.add(new Request(url, { cache: "reload" }))));
  })());
});

self.addEventListener("message", (event) => {
  if (event.data?.type !== "check-offline-cache") return;
  event.waitUntil((async () => {
    const reply = (state) => event.source?.postMessage({
      type: "offline-cache", requestId: event.data.requestId, version, state,
    });
    try {
      const cache = await caches.open(cacheName);
      if ((await missingRequired(cache)).length && event.data.repair) {
        reply("pending");
        await prepareRequired(cache);
      }
      reply((await missingRequired(cache)).length ? "incomplete" : "ready");
    } catch {
      reply("incomplete");
    }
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
    if (response.ok && optional.includes(target)) await cache.put(target, response.clone());
    return response;
  })());
});
