// StorageService · IndexedDB (ana depo) + localStorage (ayarlar, acil durum kopyası)
//
// Uygulamanın geri kalanı bellekteki tek bir durum nesnesiyle (S) çalışır; bu servis onu
// IndexedDB'ye yazar, açılışta okur, eski localStorage verisini taşır ve yedekleri doğrular.
//
// Modlar:
//   "idb"     IndexedDB çalışıyor (normal)
//   "local"   IndexedDB yok/açılamadı → bütün veri localStorage'da (eski davranış)
//   "memory"  hiçbir kalıcı depo yok → veri yalnızca bu oturumda
//
// Güvenlik ilkeleri:
//   • Eski localStorage verisi, IndexedDB'ye yazılıp geri okunarak birebir doğrulanmadan silinmez.
//     Doğrulamadan sonra da 30 gün yedek olarak tutulur.
//   • Taşıma bir kez yapılır (meta kaydı); tekrar çalışırsa hiçbir şey çoğalmaz (kayıtlar anahtarlıdır).
//   • Her yazmada küçük bir acil durum kopyası (ing90.mirror) da tutulur; IndexedDB bir gün açılamazsa
//     uygulama bu kopyayla devam eder ve IndexedDB geri geldiğinde daha yeni olan kopya benimsenir.

export const APP_ID = "ingilizce90";
export const SCHEMA_VERSION = 1;          // IndexedDB / yedek şema sürümü
const DB_NAME = "ingilizce90";
const LEGACY_KEY = "ing90v2";             // Faz 1 öncesi tek anahtar
const LEGACY_V1 = ["ing90done", "ing90notes"]; // ilk tek sayfalık sürüm
const K_SETTINGS = "ing90.settings";
const K_UI = "ing90.ui";
const K_MIRROR = "ing90.mirror";
const K_PREIMPORT = "ing90.preimport";
const LEGACY_KEEP_DAYS = 30;
const MIRROR_MAX = 2_500_000;             // ~2,5 MB üstünde acil kopya yazılmaz

// Store tanımları: ad → anahtar yolu (+ index)
const STORES = {
  meta:        { keyPath: "key" },
  lessons:     { keyPath: "day", index: ["doneAt"] },
  testResults: { keyPath: "id", index: ["day", "date"] },
  vocab:       { keyPath: "id", index: ["due", "l"] },
  daily:       { keyPath: "date" },
  notes:       { keyPath: "id" },
  profile:     { keyPath: "key" },
  history:     { keyPath: "id", autoIncrement: true, index: ["type", "at"] },   // Faz 4-6 için hazır
  mistakes:    { keyPath: "id", autoIncrement: true, index: ["ruleId", "at"] } // Faz 4-6 için hazır
};
const DATA_STORES = ["lessons", "testResults", "vocab", "daily", "notes", "profile", "history", "mistakes"];

/* ---------------- Varsayılan durum ---------------- */
export const DEF = () => ({
  v: 2,
  start: "2026-10-31",
  done: {}, tests: {}, srs: {}, fav: [], units: {}, activity: {},
  quizBest: 0, speak: null,
  history: [], mistakes: [],
  settings: { theme: "auto", rate: 0.9, voice: "" },
  last: { route: "bugun" }
});

/* ---------------- Durum ↔ kayıtlar ---------------- */
export function toRecords(S) {
  return {
    lessons: Object.entries(S.done || {}).map(([d, at]) => ({ day: +d, doneAt: at })),
    testResults: Object.entries(S.tests || {}).map(([d, t]) => ({ id: `lesson-${d}`, kind: "lesson", day: +d, pct: t.pct, best: t.best, n: t.n, date: t.date })),
    vocab: Object.entries(S.srs || {}).map(([id, v]) => ({ id, en: v.en, tr: v.tr, ok: v.ok || "", src: v.src || "", l: v.l, due: v.due, good: v.good || 0, bad: v.bad || 0, last: v.last || "" })),
    daily: Object.entries(S.activity || {}).map(([date, sec]) => ({ date, studySec: sec })),
    notes: (S.fav || []).map((f, i) => ({ id: i, en: f[0], tr: f[1] || "" })),
    profile: [{ key: "units", value: S.units || {} }, { key: "quizBest", value: S.quizBest || 0 }, { key: "speak", value: S.speak || null }],
    // Otomatik artan anahtarlı store'lar: kimlik kayıtta tutulur ki geri okunan veri birebir aynı olsun
    history: (S.history || []).map((r, i) => ({ ...r, id: Number.isInteger(r.id) ? r.id : i + 1 })),
    mistakes: (S.mistakes || []).map((r, i) => ({ ...r, id: Number.isInteger(r.id) ? r.id : i + 1 }))
  };
}
export function fromRecords(R, base = DEF()) {
  const S = base;
  S.done = {}; (R.lessons || []).forEach(r => { S.done[r.day] = r.doneAt; });
  S.tests = {}; (R.testResults || []).filter(r => r.kind === "lesson").forEach(r => { S.tests[r.day] = { pct: r.pct, best: r.best, n: r.n, date: r.date }; });
  S.srs = {}; (R.vocab || []).forEach(r => { const { id, ...v } = r; S.srs[id] = v; });
  S.activity = {}; (R.daily || []).forEach(r => { S.activity[r.date] = r.studySec; });
  S.fav = (R.notes || []).slice().sort((a, b) => a.id - b.id).map(r => [r.en, r.tr || ""]);
  const p = Object.fromEntries((R.profile || []).map(r => [r.key, r.value]));
  S.units = p.units || {}; S.quizBest = p.quizBest || 0; S.speak = p.speak || null;
  S.history = R.history || []; S.mistakes = R.mistakes || [];
  return S;
}

// Karşılaştırma için anahtarları sıralı JSON
const canon = v => JSON.stringify(v, (k, x) => x && typeof x === "object" && !Array.isArray(x) ? Object.keys(x).sort().reduce((o, key) => (o[key] = x[key], o), {}) : x);
// Doğrulamada karşılaştırılan veri: 8 veri deposunun tamamı (history ve mistakes dahil)
const dataPart = S => { const R = toRecords(S); return { done: S.done, tests: S.tests, srs: S.srs, activity: S.activity, fav: S.fav, units: S.units, quizBest: S.quizBest || 0, speak: S.speak || null, history: R.history, mistakes: R.mistakes }; };

/* ---------------- Doğrulama ---------------- */
const YMD = /^\d{4}-\d{2}-\d{2}$/;
const isYmd = s => typeof s === "string" && YMD.test(s) && !isNaN(Date.parse(s));
const isStr = (s, max, min = 0) => typeof s === "string" && s.length >= min && s.length <= max;
const isInt = (n, lo, hi) => Number.isInteger(n) && n >= lo && n <= hi;
const isNum = (n, lo, hi) => typeof n === "number" && isFinite(n) && n >= lo && n <= hi;
const VALID = {
  lessons: r => isInt(r.day, 1, 90) && isYmd(r.doneAt),
  testResults: r => isStr(r.id, 40, 1) && r.kind === "lesson" && isInt(r.day, 1, 90) && isNum(r.pct, 0, 100) && isNum(r.best, 0, 100) && isInt(r.n, 1, 100) && isYmd(r.date),
  vocab: r => isStr(r.id, 300, 1) && isStr(r.en, 500, 1) && isStr(r.tr, 500) && isStr(r.ok, 500) && isStr(r.src, 120) && isInt(r.l, 0, 6) && isYmd(r.due) && isInt(r.good, 0, 1e6) && isInt(r.bad, 0, 1e6) && (r.last === "" || isYmd(r.last)),
  daily: r => isYmd(r.date) && isNum(r.studySec, 0, 86400),
  notes: r => isInt(r.id, 0, 1e6) && isStr(r.en, 500, 1) && isStr(r.tr, 500),
  profile: r => (r.key === "units" && r.value && typeof r.value === "object" && !Array.isArray(r.value) && Object.entries(r.value).every(([k, v]) => isInt(+k, 0, 11) && typeof v === "boolean"))
    || (r.key === "quizBest" && isInt(r.value, 0, 100))
    || (r.key === "speak" && (r.value === null || (r.value && ["n", "sum", "scored", "issues"].every(k => r.value[k] === undefined || isNum(r.value[k], 0, 1e9))))),
  history: r => isInt(r.id, 1, 1e9) && isStr(r.type, 40, 1),
  mistakes: r => isInt(r.id, 1, 1e9) && isStr(r.ruleId, 80, 1)
};
function validSettings(s) {
  const out = DEF().settings; if (!s || typeof s !== "object") return { settings: out, start: null };
  if (["auto", "light", "dark"].includes(s.theme)) out.theme = s.theme;
  if (isNum(s.rate, 0.5, 1.5)) out.rate = s.rate;
  if (isStr(s.voice, 200)) out.voice = s.voice;
  return { settings: out, start: isYmd(s.start) ? s.start : null };
}
// Kayıtları süz: geçersizleri at, sayısını döndür
function filterRecords(R) {
  const out = {}, skipped = {}; let total = 0;
  for (const st of DATA_STORES) {
    const arr = Array.isArray(R?.[st]) ? R[st] : [];
    const seen = new Set();
    out[st] = [];
    for (const r of arr) {
      const key = r && (st === "lessons" ? r.day : st === "daily" ? r.date : st === "profile" ? r.key : r.id);
      let ok = false; try { ok = !!r && typeof r === "object" && VALID[st](r); } catch (e) {}
      if (ok && key !== undefined && seen.has(key)) ok = false; // aynı anahtar iki kez → ikincisi atlanır
      if (ok) { seen.add(key); out[st].push(r); total++; } else skipped[st] = (skipped[st] || 0) + 1;
    }
  }
  return { records: out, skipped, total };
}
// Eski (v:2 localStorage / eski yedek) nesneyi kayıtlara çevirip doğrula
function legacyToRecords(obj) {
  const base = DEF();
  const S = Object.assign(base, {
    done: obj.done && typeof obj.done === "object" ? obj.done : {},
    tests: obj.tests && typeof obj.tests === "object" ? obj.tests : {},
    srs: obj.srs && typeof obj.srs === "object" ? obj.srs : {},
    fav: Array.isArray(obj.fav) ? obj.fav.filter(f => Array.isArray(f)) : [],
    units: obj.units && typeof obj.units === "object" ? obj.units : {},
    activity: obj.activity && typeof obj.activity === "object" ? obj.activity : {},
    quizBest: obj.quizBest || 0, speak: obj.speak || null,
    history: Array.isArray(obj.history) ? obj.history.filter(r => r && typeof r === "object" && !Array.isArray(r)) : [],
    mistakes: Array.isArray(obj.mistakes) ? obj.mistakes.filter(r => r && typeof r === "object" && !Array.isArray(r)) : []
  });
  return toRecords(S);
}

/* ---------------- IndexedDB yardımcıları ---------------- */
let db = null, mode = "memory", info = { migratedAt: null, migratedFrom: null, lastWrite: 0, persisted: null, warnings: [] };
const reqP = r => new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
const txDone = t => new Promise((res, rej) => { t.oncomplete = () => res(); t.onerror = () => rej(t.error); t.onabort = () => rej(t.error || new Error("İşlem iptal edildi")); });

function openDB(timeoutMs = 4000) {
  return new Promise((resolve, reject) => {
    let finished = false;
    const done = (fn, v) => { if (!finished) { finished = true; clearTimeout(t); fn(v); } };
    const t = setTimeout(() => done(reject, new Error("IndexedDB zaman aşımı")), timeoutMs);
    let req;
    try {
      if (!("indexedDB" in self) || !self.indexedDB) throw new Error("Bu tarayıcıda IndexedDB yok");
      req = indexedDB.open(DB_NAME, SCHEMA_VERSION);
    } catch (e) { return done(reject, e); }
    req.onupgradeneeded = e => {
      const d = req.result;
      // Şema yükseltmeleri buraya sürüm sürüm eklenir (migration zinciri)
      if (e.oldVersion < 1) {
        for (const [name, def] of Object.entries(STORES)) {
          if (d.objectStoreNames.contains(name)) continue;
          const os = d.createObjectStore(name, { keyPath: def.keyPath, autoIncrement: !!def.autoIncrement });
          (def.index || []).forEach(ix => os.createIndex(ix, ix, { unique: false }));
        }
      }
    };
    req.onblocked = () => info.warnings.push("Veritabanı başka bir sekmede açık; sekmeleri kapatıp yenile.");
    req.onsuccess = () => {
      const d = req.result;
      d.onversionchange = () => { d.close(); db = null; };
      done(resolve, d);
    };
    req.onerror = () => done(reject, req.error || new Error("IndexedDB açılamadı"));
  });
}
async function readAll() {
  const t = db.transaction(Object.keys(STORES), "readonly");
  const out = {};
  await Promise.all(Object.keys(STORES).map(async st => { out[st] = await reqP(t.objectStore(st).getAll()); }));
  return out;
}
// Verilen store'ları tamamen yeniden yaz (tek işlem: ya hepsi ya hiçbiri)
async function writeStores(R, stores, metaPatch) {
  const names = [...stores, "meta"];
  const t = db.transaction(names, "readwrite");
  const finished = txDone(t);
  for (const st of stores) { const os = t.objectStore(st); os.clear(); for (const r of R[st]) os.put(r); }
  if (metaPatch) {
    // Geri çağırma içinde güncelle: işlem bir await yüzünden kapanmasın (eski Safari uyumu)
    const os = t.objectStore("meta"), g = os.get("schema");
    g.onsuccess = () => os.put(Object.assign({ key: "schema", schemaVersion: SCHEMA_VERSION }, g.result || {}, metaPatch));
  }
  await finished;
}

/* ---------------- localStorage yardımcıları ---------------- */
const lsGet = k => { try { return localStorage.getItem(k); } catch (e) { return null; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, v); return true; } catch (e) { return false; } };
const lsDel = k => { try { localStorage.removeItem(k); } catch (e) {} };
const lsJSON = k => { const raw = lsGet(k); if (!raw) return null; try { return JSON.parse(raw); } catch (e) { return undefined; } };
const lsOk = () => { try { const k = "ing90.__t"; localStorage.setItem(k, "1"); localStorage.removeItem(k); return true; } catch (e) { return false; } };

function readSettingsInto(S) {
  const s = lsJSON(K_SETTINGS); if (s) { const v = validSettings(s); S.settings = v.settings; if (v.start) S.start = v.start; }
  const u = lsJSON(K_UI); if (u && isStr(u.route, 60)) S.last = { route: u.route };
}
function writeSettings(S) {
  lsSet(K_SETTINGS, JSON.stringify({ ...S.settings, start: S.start }));
  lsSet(K_UI, JSON.stringify(S.last || { route: "bugun" }));
}

// Eski localStorage verisini (v2 ya da v1) oku
function readLegacy() {
  const v2 = lsJSON(LEGACY_KEY);
  if (v2 === undefined) return { error: "Eski kayıt (ing90v2) bozuk JSON içeriyor; taşınamadı ama silinmedi." };
  if (v2 && typeof v2 === "object") {
    const S = Object.assign(DEF(), v2);
    S.settings = Object.assign(DEF().settings, v2.settings || {});
    return { S, from: `localStorage:${LEGACY_KEY}` };
  }
  const S = DEF(); let any = false;
  const d = lsJSON(LEGACY_V1[0]); if (d && typeof d === "object") { S.units = d; any = true; }
  const n = lsJSON(LEGACY_V1[1]); if (Array.isArray(n)) { S.fav = n; any = true; }
  return any ? { S, from: "localStorage:ing90done+ing90notes" } : { S: null };
}

/* ---------------- Açılış ---------------- */
// Döndürür: { S, mode, info }
export async function init() {
  info = { migratedAt: null, migratedFrom: null, lastWrite: 0, persisted: null, warnings: [] };
  const local = lsOk();
  try { db = await openDB(); mode = "idb"; }
  catch (e) {
    db = null;
    mode = local ? "local" : "memory";
    info.warnings.push(local
      ? `IndexedDB kullanılamıyor (${e.message || e.name}). İlerlemen bu tarayıcının localStorage deposuna kaydediliyor.`
      : "Bu tarayıcı hiçbir kalıcı depoya izin vermiyor (gizli sekme olabilir). İlerlemen sekme kapanınca kaybolur; çıkmadan önce JSON yedeği al.");
    return { S: loadLocalMode(), mode, info };
  }

  try {
    const all = await readAll();
    const meta = (all.meta || []).find(m => m.key === "schema");
    if (!meta) {
      // Meta kaydı yok ama IndexedDB'de veri var (ör. meta elle silinmiş): eski kopyayla ÜZERİNE YAZMA, mevcut veriyi koru
      if (DATA_STORES.some(st => (all[st] || []).length)) {
        const S = fromRecords(all); readSettingsInto(S);
        await writeStores({}, [], { createdAt: Date.now(), migratedFrom: "mevcut IndexedDB verisi (meta yeniden oluşturuldu)", migratedAt: new Date().toISOString(), verified: true, lastWrite: Date.now() });
        info.warnings.push("Depo bilgisi eksikti ve yeniden oluşturuldu; verilerine dokunulmadı.");
        lastHash = hashes(toRecords(S));
        return { S, mode, info };
      }
      return { S: await migrateFromLocal(all), mode, info };
    }

    info.migratedAt = meta.migratedAt || null; info.migratedFrom = meta.migratedFrom || null; info.lastWrite = meta.lastWrite || 0;
    let S = fromRecords(all); readSettingsInto(S);
    // IndexedDB'nin geçici olarak açılamadığı bir oturumda acil kopyaya yazılmışsa, daha yeni olanı benimse
    const mirror = lsJSON(K_MIRROR);
    if (mirror && mirror.savedAt > (meta.lastWrite || 0) + 1000 && mirror.state) {
      const f = filterRecords(legacyToRecords(mirror.state));
      const adopted = fromRecords(f.records); adopted.settings = S.settings; adopted.start = S.start; adopted.last = S.last;
      await writeStores(f.records, DATA_STORES, { lastWrite: Date.now() });
      S = adopted;
      info.warnings.push("IndexedDB'nin açılamadığı bir oturumda yapılan değişiklikler geri alındı ve kaydedildi.");
    }
    cleanupLegacy(meta);
    lastHash = hashes(toRecords(S));
    requestPersist();
    return { S, mode, info };
  } catch (e) {
    // IndexedDB açıldı ama okunamadı: veriyi riske atmadan localStorage moduna geç
    db = null; mode = local ? "local" : "memory";
    info.warnings.push(`IndexedDB okunamadı (${e.message || e.name}); bu oturum localStorage'daki kopyayla çalışıyor.`);
    return { S: loadLocalMode(), mode, info };
  }
}

function loadLocalMode() {
  const mirror = lsJSON(K_MIRROR);
  const leg = readLegacy();
  let S;
  if (mirror && mirror.state) S = fromRecords(filterRecords(legacyToRecords(mirror.state)).records);
  else if (leg.S) S = Object.assign(DEF(), fromRecords(filterRecords(legacyToRecords(leg.S)).records), { start: leg.S.start || DEF().start, settings: leg.S.settings, last: leg.S.last || DEF().last });
  else S = DEF();
  if (leg.error) info.warnings.push(leg.error);
  readSettingsInto(S);
  return S;
}

// İlk açılış: eski localStorage → IndexedDB, geri okuyarak doğrula
async function migrateFromLocal(existing) {
  const leg = readLegacy();
  if (leg.error) info.warnings.push(leg.error);
  const src = leg.S;
  const S = src ? Object.assign(DEF(), src) : DEF();
  if (src) { S.settings = Object.assign(DEF().settings, src.settings || {}); S.last = src.last || DEF().last; }
  readSettingsInto(S); // daha önce ayrı ayar kaydı varsa o öncelikli
  const f = filterRecords(toRecords(S));
  const clean = fromRecords(f.records, Object.assign(DEF(), { start: S.start, settings: S.settings, last: S.last }));
  const from = src ? leg.from : "yeni kurulum";
  const now = Date.now();

  // Aynı anda iki sekme taşıma yapmasın: meta'yı aynı işlemde kontrol et
  const t = db.transaction([...DATA_STORES, "meta"], "readwrite");
  const finished = txDone(t);
  const metaOs = t.objectStore("meta");
  let raced = false;
  const g = metaOs.get("schema");
  g.onsuccess = () => {
    if (g.result) { raced = true; return; } // başka sekme taşımayı bitirmiş: hiçbir şey yazma
    for (const st of DATA_STORES) { const os = t.objectStore(st); os.clear(); for (const r of f.records[st]) os.put(r); }
    metaOs.put({ key: "schema", schemaVersion: SCHEMA_VERSION, createdAt: now, migratedFrom: from, migratedAt: null, verified: false, lastWrite: now, skipped: f.skipped });
  };
  await finished;
  if (raced) { const all = await readAll(); const S2 = fromRecords(all); readSettingsInto(S2); lastHash = hashes(toRecords(S2)); return S2; }

  // Doğrulama: geri oku ve birebir karşılaştır
  const back = fromRecords(await readAll());
  const ok = canon(dataPart(back)) === canon(dataPart(clean));
  if (!ok) {
    // Taşıma doğrulanamadı: IndexedDB'yi temizle, eski veriye dokunma, localStorage modunda devam et
    try { const t2 = db.transaction([...DATA_STORES, "meta"], "readwrite"); [...DATA_STORES, "meta"].forEach(st => t2.objectStore(st).clear()); await txDone(t2); } catch (e) {}
    db = null; mode = "local";
    info.warnings.push("Veriler IndexedDB'ye taşınırken doğrulama başarısız oldu. Eski verin olduğu gibi korunuyor; uygulama localStorage ile çalışıyor.");
    return loadLocalMode();
  }
  await writeStores({}, [], { migratedAt: new Date(now).toISOString(), verified: true });
  info.migratedAt = new Date(now).toISOString(); info.migratedFrom = from; info.lastWrite = now;
  writeSettings(clean);
  writeMirror(clean, now);
  const skippedN = Object.values(f.skipped).reduce((a, b) => a + b, 0);
  if (src) info.warnings.push(`Verilerin IndexedDB'ye taşındı ve doğrulandı${skippedN ? ` (${skippedN} bozuk kayıt atlandı)` : ""}. Eski kopya ${LEGACY_KEEP_DAYS} gün daha yedek olarak tutulacak.`);
  lastHash = hashes(f.records);
  requestPersist();
  return clean;
}

// Eski anahtar: doğrulanmış taşımadan 30 gün sonra silinir
function cleanupLegacy(meta) {
  if (!meta.verified || !meta.migratedAt) return;
  const age = (Date.now() - Date.parse(meta.migratedAt)) / 864e5;
  if (age >= LEGACY_KEEP_DAYS) { lsDel(LEGACY_KEY); LEGACY_V1.forEach(lsDel); }
}

async function requestPersist() {
  try { if (navigator.storage?.persisted) info.persisted = await navigator.storage.persisted(); if (!info.persisted && navigator.storage?.persist) info.persisted = await navigator.storage.persist(); } catch (e) {}
}

/* ---------------- Kaydetme ---------------- */
let lastHash = {}, pending = null, flushing = null, getState = null, onError = null, failCount = 0;
const hashes = R => Object.fromEntries(DATA_STORES.map(st => [st, JSON.stringify(R[st])]));

export function bind(stateGetter, errorHandler) { getState = stateGetter; onError = errorHandler; }

function writeMirror(S, at = Date.now()) {
  const payload = JSON.stringify({ savedAt: at, state: dataPart(S) });
  if (payload.length > MIRROR_MAX) return false;
  return lsSet(K_MIRROR, payload);
}

// Değişiklikleri kısa bir gecikmeyle topla ve yaz
export function scheduleSave() {
  const S = getState(); writeSettings(S);
  clearTimeout(pending); pending = setTimeout(flush, 300);
}
export async function flush() {
  clearTimeout(pending); pending = null;
  if (flushing) { await flushing; }
  const S = getState();
  writeSettings(S);
  if (mode === "local") { const ok = lsSet(LEGACY_KEY, JSON.stringify(S)) && writeMirror(S); if (!ok) report("localStorage'a yazılamadı (depo dolu olabilir). JSON yedeği al."); return; }
  if (mode !== "idb" || !db) return;
  const R = toRecords(S), H = hashes(R);
  const changed = DATA_STORES.filter(st => H[st] !== lastHash[st]);
  const now = Date.now();
  // Değişiklik yoksa acil kopyanın zamanını ileri alma (yoksa sonraki açılışta gereksiz yere "daha yeni" sanılır)
  if (!changed.length) { writeMirror(S, info.lastWrite || now); return; }
  writeMirror(S, now);
  flushing = (async () => {
    try {
      await writeStores(R, changed, { lastWrite: now });
      changed.forEach(st => lastHash[st] = H[st]); info.lastWrite = now; failCount = 0;
    } catch (e) {
      failCount++;
      if (failCount === 1) { setTimeout(flush, 1500); }
      else report(`IndexedDB'ye yazılamadı (${e.name || e.message}). Değişiklikler acil durum kopyasında duruyor; JSON yedeği alman önerilir.`);
    }
  })();
  await flushing; flushing = null;
}
function report(msg) { info.warnings.push(msg); onError && onError(msg); }

// Sayfa kapanırken bekleyen yazmayı kaçırma
if (typeof document !== "undefined") {
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden" && getState) flush(); });
  addEventListener("pagehide", () => { if (getState) flush(); });
}

/* ---------------- Yedekleme ---------------- */
// Gerçekten boş yedek: bütün bölümler var ama kullanıcı ilerlemesi yok (profil yalnızca varsayılan değerlerde)
function isEmptyData(R) {
  if (DATA_STORES.some(st => st !== "profile" && R[st].length)) return false;
  const p = Object.fromEntries(R.profile.map(r => [r.key, r.value]));
  return !Object.values(p.units || {}).some(Boolean) && !p.quizBest && !(p.speak && p.speak.n);
}
export function exportBackup(S) {
  const R = toRecords(S);
  return { app: APP_ID, schemaVersion: SCHEMA_VERSION, exportedAt: new Date().toISOString(), settings: { ...S.settings, start: S.start }, stores: R, counts: Object.fromEntries(DATA_STORES.map(st => [st, R[st].length])) };
}

// Yedek metnini çöz ve doğrula. Hata durumunda Error fırlatır (hiçbir şey değişmez).
export function parseBackup(text) {
  if (typeof text !== "string" || !text.trim()) throw new Error("Dosya boş.");
  if (text.length > 20_000_000) throw new Error("Dosya çok büyük (20 MB üstü); bu bir yedek dosyası olamaz.");
  let obj;
  try { obj = JSON.parse(text); } catch (e) { throw new Error("Dosya geçerli bir JSON değil (bozuk ya da yarım kalmış olabilir)."); }
  if (!obj || typeof obj !== "object" || Array.isArray(obj)) throw new Error("Dosya yapısı tanınmadı.");
  let R, settings = null, fmt;
  if (obj.app === APP_ID) {
    if (!isInt(obj.schemaVersion, 1, 1000)) throw new Error("Yedekte şema sürümü yok ya da geçersiz.");
    if (obj.schemaVersion > SCHEMA_VERSION) throw new Error(`Bu yedek daha yeni bir uygulama sürümünden (şema ${obj.schemaVersion}); bu sürüm şema ${SCHEMA_VERSION}'e kadar okuyabiliyor. Sayfayı yenileyip tekrar dene.`);
    if (!obj.stores || typeof obj.stores !== "object" || Array.isArray(obj.stores)) throw new Error("Yedekte veri bölümü (stores) yok.");
    // Beklenen 8 veri deposunun hepsi bulunmalı ve dizi olmalı; eksik ya da hatalı bölüm varsa yedek reddedilir
    const missing = DATA_STORES.filter(st => !(st in obj.stores)), notArray = DATA_STORES.filter(st => st in obj.stores && !Array.isArray(obj.stores[st]));
    if (missing.length) throw new Error(`Yedekte eksik veri bölümü var: ${missing.join(", ")}. Eksik bir yedek mevcut verinin silinmesine yol açabileceği için kabul edilmiyor.`);
    if (notArray.length) throw new Error(`Yedekte hatalı biçimli veri bölümü var: ${notArray.join(", ")} (liste olmalı).`);
    R = obj.stores; settings = obj.settings; fmt = `şema ${obj.schemaVersion}`;
  } else if (obj.v === 2 && (obj.done || obj.srs || obj.tests || obj.fav)) {
    // Eski sürüm yedeği: o sürümün her zaman yazdığı bölümler de zorunlu
    const isObj = v => v && typeof v === "object" && !Array.isArray(v);
    const bad = ["done", "tests", "srs"].filter(k => !isObj(obj[k])).concat(Array.isArray(obj.fav) ? [] : ["fav"]);
    if (bad.length) throw new Error(`Eski sürüm yedeğinde eksik ya da hatalı bölüm var: ${bad.join(", ")}.`);
    R = legacyToRecords(obj); settings = { ...(obj.settings || {}), start: obj.start }; fmt = "eski sürüm yedeği (v2)";
  } else throw new Error("Bu dosya İngilizce 90 Gün uygulamasına ait bir yedek değil.");
  const f = filterRecords(R);
  const given = DATA_STORES.reduce((a, st) => a + (Array.isArray(R[st]) ? R[st].length : 0), 0);
  if (given > 0 && f.total === 0) throw new Error("Yedekteki kayıtların hiçbiri doğrulamadan geçmedi; dosya bozuk ya da uyumsuz.");
  const vs = validSettings(settings);
  return { records: f.records, skipped: f.skipped, total: f.total, empty: isEmptyData(f.records), settings: vs.settings, start: vs.start, fmt, exportedAt: isStr(obj.exportedAt, 40) ? obj.exportedAt : null };
}

// Doğrulanmış yedeği uygula: önce mevcut veriyi geri alma için sakla, sonra hepsini yaz ve geri okuyarak kontrol et
export async function applyBackup(parsed, current) {
  const before = exportBackup(current);
  const keep = JSON.stringify(before);
  const savedUndo = keep.length < MIRROR_MAX && lsSet(K_PREIMPORT, keep);
  const S = fromRecords(parsed.records, Object.assign(DEF(), { settings: parsed.settings, start: parsed.start || current.start, last: { route: "bugun" } }));
  if (mode === "idb" && db) {
    await writeStores(parsed.records, DATA_STORES, { lastWrite: Date.now() });
    const back = fromRecords(await readAll());
    if (canon(dataPart(back)) !== canon(dataPart(S))) {
      // Geri okunan veri eşleşmedi: eski veriyi geri koy
      await writeStores(toRecords(current), DATA_STORES, { lastWrite: Date.now() });
      throw new Error("Yedek yazıldı ama doğrulanamadı; önceki verin geri konuldu.");
    }
    lastHash = hashes(parsed.records); info.lastWrite = Date.now();
  }
  writeSettings(S); writeMirror(S);
  if (mode === "local") lsSet(LEGACY_KEY, JSON.stringify(S));
  return { S, savedUndo };
}
export const undoAvailable = () => !!lsGet(K_PREIMPORT);
export function undoBackupText() { return lsGet(K_PREIMPORT); }
export function clearUndo() { lsDel(K_PREIMPORT); }

// Bütün kullanıcı verisini sil (ayarlar dahil). Meta kalır ki eski localStorage kopyası yeniden taşınmasın.
export async function resetStorage() {
  if (mode === "idb" && db) { const t = db.transaction(DATA_STORES, "readwrite"); DATA_STORES.forEach(st => t.objectStore(st).clear()); await txDone(t); await writeStores({}, [], { lastWrite: Date.now() }); }
  [LEGACY_KEY, ...LEGACY_V1, K_SETTINGS, K_UI, K_MIRROR, K_PREIMPORT].forEach(lsDel);
  lastHash = hashes(toRecords(DEF()));
}

export async function status() {
  let counts = null;
  if (mode === "idb" && db) { try { const all = await readAll(); counts = Object.fromEntries(DATA_STORES.map(st => [st, all[st].length])); } catch (e) {} }
  let quota = null;
  try { if (navigator.storage?.estimate) { const q = await navigator.storage.estimate(); quota = { usage: q.usage, quota: q.quota }; } } catch (e) {}
  return { mode, schemaVersion: SCHEMA_VERSION, counts, quota, legacyPresent: !!lsGet(LEGACY_KEY), ...info };
}
export const getMode = () => mode;
