/* Deniz'in Gökyüzü: çevrimdışı önbellek. Yeni sürümde SURUM değişir, eski önbellek silinir. */
const SURUM = "dg-0.1.0";
const DOSYALAR = ["./", "index.html", "manifest.webmanifest", "js/astronomy.browser.min.js", "js/gok.js", "js/sensor.js",
  "js/ciz.js", "js/hikayeler.js", "js/oyun.js", "js/ana.js", "veri/yildizlar.json", "veri/takimyildizlar.json",
  "veri/samanyolu.json", "veri/derin.json", "ikon/ikon-180.png", "ikon/ikon-192.png", "ikon/ikon-512.png"];
self.addEventListener("install", e => {
  e.waitUntil(caches.open(SURUM).then(c => c.addAll(DOSYALAR)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(k => Promise.all(k.filter(a => a !== SURUM).map(a => caches.delete(a))))
    .then(() => self.clients.claim()));
});
/* Önce ağ (güncel sürüm gelsin), 3 sn içinde gelmezse ya da internet yoksa kayıtlı kopya. */
self.addEventListener("fetch", e => {
  if (e.request.method !== "GET" || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith((async () => {
    const onbellek = await caches.open(SURUM);
    try {
      const ag = await Promise.race([fetch(e.request), new Promise((_, h) => setTimeout(() => h(new Error("zaman")), 3000))]);
      if (ag && ag.ok) onbellek.put(e.request, ag.clone());
      return ag;
    } catch (hata) {
      const kayitli = await onbellek.match(e.request, { ignoreSearch: true });
      if (kayitli) return kayitli;
      throw hata;
    }
  })());
});
