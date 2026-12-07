// Uygulama durumu (bellekte) · tarih yardımcıları · seri ve süre takibi
// Kalıcı kayıt services/storage.js (StorageService) üzerinden yapılır: IndexedDB, olmazsa localStorage.
// Görünümler eskisi gibi state() ile okur, save() ile kaydeder; save() birkaç yüz ms içinde toplu yazar.
import * as storage from "./services/storage.js";

let S = storage.DEF();
let errHandler = null;

export const pad = n => String(n).padStart(2, "0");
export const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const parseYmd = s => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); };
export const today = () => ymd(new Date());
export const addDays = (s, n) => { const d = parseYmd(s); d.setDate(d.getDate() + n); return ymd(d); };
export const diffDays = (a, b) => Math.round((parseYmd(b) - parseYmd(a)) / 864e5);

// Açılış: depoyu aç, gerekirse eski veriyi taşı. Uyarıları döndürür.
export async function init(onError) {
  errHandler = onError;
  storage.bind(() => S, msg => errHandler && errHandler(msg));
  const r = await storage.init();
  S = r.S;
  return r;
}

export function save() { storage.scheduleSave(); }
export const flushNow = () => storage.flush();
export const canSave = () => storage.getMode() !== "memory";
export const storageMode = () => storage.getMode();
export const state = () => S;

// Yedek: dışa aktar / doğrula / uygula / geri al
export const exportBackup = () => storage.exportBackup(S);
export const parseBackup = text => storage.parseBackup(text);
export async function applyBackup(parsed) {
  await storage.flush();
  const r = await storage.applyBackup(parsed, S);
  S = r.S;
  return r;
}
export const undoAvailable = storage.undoAvailable;
export async function undoImport() {
  const text = storage.undoBackupText(); if (!text) throw new Error("Geri alınacak bir içe aktarma yok.");
  const parsed = storage.parseBackup(text);
  const r = await storage.applyBackup(parsed, S);
  S = r.S; storage.clearUndo();
}
export async function resetAll() { await storage.resetStorage(); S = storage.DEF(); await storage.flush(); }
export const storageStatus = () => storage.status();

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
      S.activity[t] = Math.min(86400, (S.activity[t] || 0) + 15);
      save();
    }
  }, 15000);
}
