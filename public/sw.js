/*
 * Lets the app start with no network once it has been opened. It never makes an online visit slower or older:
 *  - the page (index.html) is fetched from the network first, so a new deploy shows on the next load, and the
 *    saved copy is only used when the network fails or takes over 4 seconds. The fetch always checks with the
 *    server ("no-cache" is a cheap conditional request, not a download), because GitHub Pages lets browsers keep
 *    a page for 10 minutes, which would otherwise show the old version for that long after a deploy;
 *  - the built files in /assets/ have a new name whenever they change, so they are served from the saved copy
 *    and fetched once. Files an old deploy left behind are dropped each time the page is fetched.
 * This file doesn't need to change when the app does.
 */
const CACHE = "garden-v1";
const PAGE_TIMEOUT_MS = 4000;
const pageUrl = new URL("./", self.location).href;

const assetsIn = (html) =>
  [...html.matchAll(/(?:src|href)="([^"]*\/assets\/[^"]+)"/g)].map((m) => new URL(m[1], pageUrl).href);

/** Saves the page and the files it names, and forgets cached assets it no longer names. */
async function savePage(response) {
  const cache = await caches.open(CACHE);
  const html = await response.clone().text();
  const wanted = assetsIn(html);
  await cache.put(pageUrl, response);
  await Promise.all(wanted.map((url) => cache.match(url).then((hit) => hit || cache.add(url).catch(() => {}))));
  for (const req of await cache.keys()) {
    if (req.url.includes("/assets/") && !wanted.includes(req.url)) await cache.delete(req);
  }
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    fetch(pageUrl, { cache: "reload" })
      .then(savePage)
      .catch(() => {}),
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((names) => Promise.all(names.filter((n) => n !== CACHE).map((n) => caches.delete(n))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.mode === "navigate") {
    event.respondWith(
      (async () => {
        const saved = () => caches.match(pageUrl);
        try {
          const response = await Promise.race([
            fetch(request.url, { cache: "no-cache" }),
            new Promise((_, reject) => setTimeout(() => reject(new Error("slow")), PAGE_TIMEOUT_MS)),
          ]);
          // Only a visit to the app itself is the page; anything else the site serves is passed on
          if (response.ok && url.pathname === new URL(pageUrl).pathname) event.waitUntil(savePage(response.clone()));
          return response;
        } catch {
          return (await saved()) || fetch(request);
        }
      })(),
    );
    return;
  }

  if (url.pathname.includes("/assets/")) {
    event.respondWith(
      caches.match(request).then(
        (hit) =>
          hit ||
          fetch(request).then((response) => {
            if (response.ok) {
              const copy = response.clone();
              caches.open(CACHE).then((c) => c.put(request, copy));
            }
            return response;
          }),
      ),
    );
  }
});
