// Kalıcı durum (localStorage) · tarih yardımcıları · seri ve süre takibi
const KEY = "ing90v2";
const DEF = () => ({
  v: 2,
  start: "2026-10-31",
  done: {},        // { gün: "YYYY-MM-DD" }
  tests: {},       // { gün: {pct, best, n, date} }
  srs: {},         // { id: {en, tr, ok, src, l, due, good, bad, last} }
  fav: [],         // [[en, tr]] kalıp defteri
  units: {},       // eski 12 bölümün "tamamladım" işaretleri
  activity: {},    // { "YYYY-MM-DD": saniye }
  quizBest: 0,     // genel mini test en iyi skor
  settings: { theme: "auto", rate: 0.9, voice: "" },
  last: { route: "bugun" }
});

let S = DEF();
let saveOk = true;

export const pad = n => String(n).padStart(2, "0");
export const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const parseYmd = s => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); };
export const today = () => ymd(new Date());
export const addDays = (s, n) => { const d = parseYmd(s); d.setDate(d.getDate() + n); return ymd(d); };
export const diffDays = (a, b) => Math.round((parseYmd(b) - parseYmd(a)) / 864e5);

export function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) S = Object.assign(DEF(), JSON.parse(raw));
    else migrate();
  } catch (e) { saveOk = false; }
  S.settings = Object.assign(DEF().settings, S.settings || {});
  return S;
}

// Eski sürümün (tek sayfalık rehber) verilerini taşı
function migrate() {
  try {
    const oldDone = JSON.parse(localStorage.getItem("ing90done") || "null");
    if (oldDone) S.units = oldDone;
    const oldNotes = JSON.parse(localStorage.getItem("ing90notes") || "null");
    if (Array.isArray(oldNotes)) S.fav = oldNotes;
  } catch (e) {}
  save();
}

export function save() {
  try { localStorage.setItem(KEY, JSON.stringify(S)); saveOk = true; }
  catch (e) { saveOk = false; }
}
export const canSave = () => saveOk;
export const state = () => S;

export function replaceAll(obj) {
  if (!obj || typeof obj !== "object" || obj.v !== 2) throw new Error("Bu dosya bu siteye ait bir yedek değil.");
  S = Object.assign(DEF(), obj);
  S.settings = Object.assign(DEF().settings, obj.settings || {});
  save();
}
export function resetAll() { S = DEF(); save(); }

// Program günü: başlangıçtan bugüne
export function programDay() {
  const d = diffDays(S.start, today()) + 1;
  return Math.max(1, Math.min(90, d));
}

// Çalışma aktivitesi ve seri
export function markActive(sec = 0) {
  const t = today();
  S.activity[t] = (S.activity[t] || 0) + sec;
  save();
}
export function streak() {
  let n = 0, d = today();
  if (!(d in S.activity)) d = addDays(d, -1);
  while (d in S.activity) { n++; d = addDays(d, -1); }
  return n;
}
let timer = null;
export function startTimer() {
  if (timer) return;
  timer = setInterval(() => {
    if (document.visibilityState === "visible") {
      const t = today();
      S.activity[t] = (S.activity[t] || 0) + 15;
      try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {}
    }
  }, 15000);
}
