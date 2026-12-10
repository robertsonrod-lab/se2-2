/* SE2-2 test build service worker. Scope is limited to /se2-2/ (this file's folder).
   It only ever touches caches whose names start with "se22-form-"; other apps on this origin
   (for example the live /se2a-flight-record/ form) keep their own caches untouched. */
const PREFIX = "se22-form-";
const CACHE = PREFIX + "v2";
const ASSETS = [
  "./",
  "./index.html",
  "./recipient.html",
  "./lockcode.js",
  "./manifest.json",
  "./recipient-manifest.json",
  "./icon-192-se22.png",
  "./icon-512-se22.png",
  "./apple-touch-icon-se22.png",
  "./icon-192-rcpt.png",
  "./icon-512-rcpt.png",
  "./apple-touch-icon-rcpt.png"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll(ASSETS)).then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k.startsWith(PREFIX) && k !== CACHE).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin || !url.pathname.startsWith(new URL("./", self.location.href).pathname)) return;
  event.respondWith(
    caches.open(CACHE).then((cache) => cache.match(req)).then((cached) => {
      const fetchPromise = fetch(req)
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE).then((cache) => cache.put(req, copy));
          }
          return res;
        })
        .catch(() => cached || Response.error());
      return cached || fetchPromise;
    })
  );
});

/* Another app on this origin (the live /se2a-flight-record/ form) cleans up "other" caches when it updates, which
   would remove ours. The pages ask us to re-fill our cache if that ever happens. */
self.addEventListener("message", (event) => {
  if (!event.data || event.data.type !== "ensure-cache") return;
  event.waitUntil(
    caches.open(CACHE).then((cache) =>
      Promise.all(ASSETS.map((a) => cache.match(a).then((hit) => (hit ? null : cache.add(a).catch(() => {})))))
    ).catch(() => {})
  );
});
