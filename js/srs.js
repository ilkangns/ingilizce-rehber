// Aralıklı tekrar (Spaced Repetition)
// Seviye → gün aralığı: öğrenildiği gün, 1, 3, 7, 14, 30, 60
import { state, save, today, addDays } from "./store.js";

export const STEPS = [0, 1, 3, 7, 14, 30, 60];
export const LEARNED_LEVEL = 4; // 14 günlük aralığa ulaşan kelime "öğrenildi" sayılır

export function has(id) { return !!state().srs[id]; }

export function add(id, en, tr, ok = "", src = "") {
  const s = state().srs;
  if (s[id]) return false;
  s[id] = { en, tr, ok, src, l: 0, due: today(), good: 0, bad: 0, last: "" };
  save();
  return true;
}

export function remove(id) { delete state().srs[id]; save(); }

// Bildim: bir seviye yukarı · Bilemedim: 1 güne geri döner (daha sık tekrar)
export function grade(id, knew) {
  const it = state().srs[id]; if (!it) return;
  if (knew) { it.l = Math.min(it.l + 1, STEPS.length - 1); it.good++; }
  else { it.l = 1; it.bad++; }
  it.due = addDays(today(), knew ? STEPS[it.l] : 1);
  it.last = today();
  save();
}

// Testte yanlış yapılan kelimeyi tekrar listesine al / öne çek
export function missed(id, en, tr, ok, src) {
  const s = state().srs;
  if (!s[id]) add(id, en, tr, ok, src);
  const it = s[id]; it.l = 1; it.bad++; it.due = addDays(today(), 1); save();
}

export function markLearned(id) {
  const it = state().srs[id]; if (!it) return;
  it.l = 5; it.due = addDays(today(), STEPS[5]); it.last = today(); save();
}

export function dueList() {
  const t = today();
  return Object.entries(state().srs).filter(([, v]) => v.due <= t).map(([id, v]) => ({ id, ...v }))
    .sort((a, b) => a.l - b.l || b.bad - a.bad);
}
export function stats() {
  const all = Object.values(state().srs);
  const box = STEPS.map(() => 0);
  all.forEach(v => box[v.l]++);
  return { total: all.length, learned: all.filter(v => v.l >= LEARNED_LEVEL).length, due: dueList().length, box };
}
export const isLearned = id => (state().srs[id]?.l ?? -1) >= LEARNED_LEVEL;
