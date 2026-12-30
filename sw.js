const CACHE = "atem-v65-kurz-erinnerung";
const FILES = ["./", "index.html", "manifest.webmanifest", "icon-180.png", "icon-192.png", "icon-512.png"];
// cache: "reload" / "no-cache" skip the browser's HTTP cache (GitHub Pages keeps files up to 10 min), so a new version shows up on the next open
self.addEventListener("install", e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: "reload" }))))); self.skipWaiting(); });
self.addEventListener("activate", e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k))))); self.clients.claim(); });
self.addEventListener("fetch", e => {
  if (e.request.method !== "GET") return;
  // network first (so updates arrive), cache as offline fallback
  e.respondWith(fetch(e.request, { cache: "no-cache" }).then(r => { const cp = r.clone(); caches.open(CACHE).then(c => c.put(e.request, cp)); return r; })
    .catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || caches.match("index.html"))));
});
// reminders from the push server (push/worker.js)
self.addEventListener("push", e => {
  let d = {}; try { d = e.data ? e.data.json() : {}; } catch (x) { d = { body: e.data ? e.data.text() : "" }; }
  e.waitUntil(self.registration.showNotification(d.title || "Habits", { body: d.body || "", tag: d.tag || "atem", icon: "icon-192.png", badge: "icon-192.png", data: { tab: d.tag === "ne" ? "tab-nem" : d.tag === "qc" ? "tab-checkin" : "tab-fast" } }));
});
self.addEventListener("notificationclick", e => {
  e.notification.close();
  const tab = (e.notification.data || {}).tab || "tab-fast";
  e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(cs => {
    if (!cs.length) return self.clients.openWindow(tab === "tab-nem" ? "./#nem" : tab === "tab-checkin" ? "./#kurz" : "./#fasten");
    cs[0].postMessage({ go: tab }); return cs[0].focus();
  }));
});
