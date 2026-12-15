// İngilizce 90 Gün — service worker: uygulama dosyalarını önbelleğe alır, internet yokken de açılmasını sağlar.
// Strateji: AĞ ÖNCELİKLİ. İnternet varsa her zaman sunucudaki en yeni dosya gelir (güncellemeler hemen görünür);
// ağ yoksa ya da çok yavaşsa önbellekteki son kopya kullanılır. Yalnızca bu sitenin dosyaları önbelleğe alınır.
// Kullanıcı verisi (ilerleme) burada DEĞİL, IndexedDB/localStorage'dadır; service worker ona dokunmaz.
const VERSION = "a0cd36cdc3";
const CACHE = "ing90-" + VERSION;
const PRECACHE = [
  "./",
  "index.html",
  "manifest.webmanifest",
  "css/style.css",
  "icons/apple-touch-icon.png",
  "icons/icon-192.png",
  "icons/icon-512.png",
  "icons/maskable-512.png",
  "js/app.js",
  "js/boot-check.js",
  "js/data/grammar.js",
  "js/data/lessons-01.js",
  "js/data/lessons-02.js",
  "js/data/lessons-03.js",
  "js/data/lessons-04.js",
  "js/data/lessons-05.js",
  "js/data/lessons-06.js",
  "js/data/lessons-07.js",
  "js/data/lessons-08.js",
  "js/data/lessons-09.js",
  "js/data/lessons.js",
  "js/data/patterns.js",
  "js/data/pron.js",
  "js/data/scenarios.js",
  "js/data/units.js",
  "js/quiz.js",
  "js/services/storage.js",
  "js/services/stt.js",
  "js/services/tts.js",
  "js/speakcheck.js",
  "js/speech.js",
  "js/srs.js",
  "js/store.js",
  "js/teacher/ai-config.js",
  "js/teacher/ai.js",
  "js/teacher/engine.js",
  "js/teacher/personal.js",
  "js/teacher/scripts.js",
  "js/teacher/talk.js",
  "js/teacher/textutil.js",
  "js/theme.js",
  "js/ui.js",
  "js/views-learn.js",
  "js/views-patterns.js",
  "js/views-practice.js",
  "js/views-teacher.js",
  "js/views-tools.js"
];
const SLOW_MS = 4000;

self.addEventListener("install", e => {
  e.waitUntil(caches.open(CACHE)
    .then(c => Promise.all(PRECACHE.map(u => c.add(new Request(u, { cache: "reload" })).catch(() => null))))
    .then(() => self.skipWaiting()));
});
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k.startsWith("ing90-") && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener("fetch", e => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // yazı tipleri vb. dış adresler tarayıcıya bırakılır
  e.respondWith(networkFirst(req));
});
async function networkFirst(req) {
  const cache = await caches.open(CACHE);
  const fromCache = () => cache.match(req, { ignoreSearch: true }).then(m => m || (req.mode === "navigate" ? cache.match("./") || cache.match("index.html") : undefined));
  // "no-cache": tarayıcının HTTP önbelleği yerine sunucuya "değişti mi?" diye sorar (değişmediyse küçük 304 cevabı gelir)
  const fresh = req.mode === "navigate" ? fetch(req.url, { cache: "no-cache", credentials: "same-origin" }) : fetch(new Request(req, { cache: "no-cache" }));
  const net = fresh.then(res => { if (res.ok && res.type === "basic") cache.put(req, res.clone()).catch(() => {}); return res; });
  // Ağ çok yavaşsa ve önbellekte kopya varsa onu göster; ağ cevabı yine de önbelleği günceller
  const slow = new Promise(r => setTimeout(r, SLOW_MS)).then(fromCache);
  try {
    const first = await Promise.race([net, slow.then(m => m || net)]);
    return first;
  } catch (err) {
    const m = await fromCache();
    if (m) return m;
    throw err;
  }
}
