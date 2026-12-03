// 90 günlük dersin tamamı ve 12 bölümle eşleşmesi
import l1 from "./lessons-01.js"; import l2 from "./lessons-02.js"; import l3 from "./lessons-03.js";
import l4 from "./lessons-04.js"; import l5 from "./lessons-05.js"; import l6 from "./lessons-06.js";
import l7 from "./lessons-07.js"; import l8 from "./lessons-08.js"; import l9 from "./lessons-09.js";
import { U } from "./units.js";

export const LESSONS = [...l1, ...l2, ...l3, ...l4, ...l5, ...l6, ...l7, ...l8, ...l9];
export const lesson = d => LESSONS[d - 1];
export const unitOf = d => U.findIndex(u => d >= u.d[0] && d <= u.d[1]);
export const PHASES = [[1, 30, "Temel"], [31, 60, "Hikâye ve plan"], [61, 90, "Akıcılık"]];
export const phaseOf = d => PHASES.findIndex(p => d >= p[0] && d <= p[1]);

// Kelime bankası: derslerdeki kelimeler (aynı kelime + anlam bir kez)
export const VOCAB = (() => {
  const seen = new Set(), out = [];
  LESSONS.forEach(L => L.w.forEach((w, i) => {
    const k = (w[0] + "|" + w[1]).toLowerCase();
    if (seen.has(k)) return; seen.add(k);
    out.push({ id: `L${L.d}-${i}`, en: w[0], tr: w[1], ok: w[2], exEn: w[3], exTr: w[4], use: w[5], cat: w[6], d: L.d });
  }));
  return out;
})();
