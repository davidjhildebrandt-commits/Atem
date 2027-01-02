const CACHE = "atem-v110-nachholen";
const FILES = ["./", "index.html", "manifest.webmanifest", "icon-180.png", "icon-192.png", "icon-512.png"];
// cache: "reload" / "no-cache" skip the browser's HTTP cache (GitHub Pages keeps files up to 10 min), so a new version shows up on the next open
self.addEventListener("install", e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: "reload" }))))); self.skipWaiting(); });
// other web apps under the same github.io address share this storage: only delete old caches of this app
self.addEventListener("activate", e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith("atem-") && k !== CACHE).map(k => caches.delete(k))))); self.clients.claim(); });
self.addEventListener("fetch", e => {
  // only the app's own files; the push server and anything else goes straight to the network and never into the cache
  if (e.request.method !== "GET" || !e.request.url.startsWith(self.registration.scope)) return;
  // network first (so updates arrive), but a slow connection may hold the start up for 1.5 s at most: then the saved
  // copy opens and the new version, still loading in the background, shows up on the next open
  const box = caches.open(CACHE);
  const net = fetch(e.request, { cache: "no-cache" }).then(r => { if (r.ok) { const cp = r.clone(); return box.then(c => c.put(e.request, cp)).then(() => r, () => r); } return r; });
  // an error page (404 or 503 while GitHub Pages is being updated) never replaces a saved copy
  const saved = () => box.then(c => c.match(e.request, { ignoreSearch: true }).then(r => r || (e.request.mode === "navigate" ? c.match("index.html") : undefined))).catch(() => undefined);
  e.waitUntil(net.catch(() => {}));
  e.respondWith(Promise.race([net.catch(() => null), new Promise(ok => setTimeout(ok, 1500))]).then(r => r && r.ok ? r : saved().then(c => c || net)));
});
// reminders from the push server (push/worker.js)
self.addEventListener("push", e => {
  let d = {}; try { d = e.data ? e.data.json() : {}; } catch (x) { d = { body: e.data ? e.data.text() : "" }; }
  e.waitUntil(self.registration.showNotification(d.title || "Habits", { body: d.body || "", tag: d.tag || "atem", icon: "icon-192.png", badge: "icon-192.png", data: { tab: d.tag === "ne" ? "tab-nem" : d.tag === "qc" ? "tab-checkin" : "tab-fast" } }));
});
self.addEventListener("notificationclick", e => {
  e.notification.close();
  const tab = (e.notification.data || {}).tab || "tab-fast";
  e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(all => {
    const cs = all.filter(c => c.url.startsWith(self.registration.scope));   // not another web app under the same address
    if (!cs.length) return self.clients.openWindow(tab === "tab-nem" ? "./#nem" : tab === "tab-checkin" ? "./#kurz" : "./#fasten");
    cs[0].postMessage({ go: tab }); return cs[0].focus();
  }));
});
