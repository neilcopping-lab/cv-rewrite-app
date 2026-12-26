// Makes The Com’mon People installable, and shows a friendly page when
// there's no signal. It keeps that page, its look and the icon on the phone and
// nothing else: no CV, no account page, no job and no answer is ever stored here.
const KEEP = "cq-jobs-v3";
const FILES = ["/offline.html", "/css/jobseekers.css", "/img/js-icon-192.png", "/img/tcp-logo.svg", "/css/app-colours.css", "/img/apps/job-logo.svg"];
self.addEventListener("install", (e) => e.waitUntil(caches.open(KEEP).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: "reload" })))).then(() => self.skipWaiting())));
self.addEventListener("activate", (e) => e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== KEEP).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener("fetch", (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || u.origin !== location.origin) return;
  if (e.request.mode === "navigate") e.respondWith(fetch(e.request).catch(() => caches.match("/offline.html")));
  else if (FILES.includes(u.pathname)) e.respondWith(fetch(e.request).catch(() => caches.match(u.pathname)));
});
