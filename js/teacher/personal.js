// Kişiselleştirilmiş konuşmalar (yapay zekâ değil): önceki hatalarını tekrar çalışma ve öğrendiğin kelimelerle konuşma
import { clean } from "./textutil.js";

/* ---------- Hatalarımı çalış ---------- */
// mistakes: ilerleme kaydındaki hatalar ({ id, ruleId, text, found, corrected, fixed, at })
// Aynı kuraldan bir tane (en yenisi), henüz düzeltilmemişler önce; en çok 5
export function pickMistakes(mistakes, n = 5) {
  const byRule = new Map();
  [...mistakes].reverse().forEach(m => { if (m && m.ruleId && m.text && !byRule.has(m.ruleId)) byRule.set(m.ruleId, m); });
  const list = [...byRule.values()];
  return [...list.filter(m => !m.fixed), ...list.filter(m => m.fixed)].slice(0, n);
}
// Düzeltmenin doğru örneğini çıkar: '"I am engineer" değil "I'm an engineer".' → "I'm an engineer"
export const rightOf = fix => ((String(fix || "").match(/değil "([^"]+)"/) || [])[1]) || (/^[A-Za-z]/.test(fix || "") ? fix : "");

export function mistakesScript(mistakes) {
  const picked = pickMistakes(mistakes);
  const turns = picked.map(m => ({
    fix: m, q: `Earlier you said: "${m.text}". Can you say it correctly now?`,
    tr: `Daha önce şunu söylemiştin: "${m.text}". Şimdi doğrusunu söyleyebilir misin?`,
    simple: `Say this sentence again, but correctly: "${m.text}"`,
    help: `Kural: ${m.ruleId}${rightOf(m.corrected) ? ` Örnek doğru kullanım: "${rightOf(m.corrected)}"` : ""}`,
    ex: rightOf(m.corrected) || m.text
  }));
  return { id: "hatalar", t: "Hatalarımı çalış", d: "Önceki konuşmalarda düzeltilen cümlelerini doğru söyle", role: "Öğretmenin", roleEn: "teacher", meJob: "I'm your English teacher.", pat: [], noFollow: true, turns, empty: !turns.length };
}

/* ---------- Kelimelerimle konuş ---------- */
// Tekrar listesindeki kelimeler (önce zamanı gelenler ve zayıf olanlar), yoksa tamamlanan derslerin kelimeleri
export function pickWords({ srs = {}, done = {}, vocab = [], today = "", day = 1 }, n = 5) {
  const byId = new Map(vocab.map(w => [w.id, w]));
  const inList = Object.entries(srs).filter(([id]) => byId.has(id)).map(([id, v]) => ({ ...byId.get(id), l: v.l, due: v.due }))
    .sort((a, b) => (a.due <= today ? 0 : 1) - (b.due <= today ? 0 : 1) || a.l - b.l);
  const fromLessons = vocab.filter(w => done[w.d] && !srs[w.id]);
  const todays = vocab.filter(w => w.d === day);
  const seen = new Set(), out = [];
  for (const w of [...inList, ...fromLessons, ...todays]) { if (!seen.has(w.en) && /^[a-z][a-z' -]*$/i.test(w.en)) { seen.add(w.en); out.push(w); } if (out.length >= n) break; }
  return out;
}
const stem = w => clean(w).replace(/(ing|ed|es|s)$/, "");
// Kelimenin türüne göre kişisel soru (fiil, sıfat); diğerlerinde hayatınla ilgili bir cümle
function questionFor(w) {
  if (w.cat === "fi") return { q: `Tell me about a time you had to ${w.en}. Use the word "${w.en}".`, tr: `"${w.en}" (${w.tr}) zorunda kaldığın bir anı anlat; bu kelimeyi kullan.` };
  if (w.cat === "si") return { q: `Who or what do you know that is ${w.en}? Use the word "${w.en}".`, tr: `Tanıdığın ${w.tr} biri ya da bir şey var mı? "${w.en}" kelimesini kullan.` };
  return { q: `Tell me something about your life. Use the word "${w.en}".`, tr: `Hayatınla ilgili bir şey anlat; "${w.en}" (${w.tr}) kelimesini kullan.` };
}
export function wordsScript(words) {
  const turns = words.map(w => {
    const { q, tr } = questionFor(w);
    return { q, tr, simple: `Use "${w.en}" in a short sentence. For example: ${w.exEn}`, help: `"${w.en}" ${w.tr} demek. Örnek: "${w.exEn}" (${w.exTr})`, ex: w.exEn, word: w, match: new RegExp(`\\b${stem(w.en).replace(/[^a-z' ]/g, "")}`), ack: ["Great sentence!", "Nice, you used it well!", "Perfect use of the word!", "Well done!"] };
  });
  if (turns.length) turns.push({ q: "Which of these words was the most difficult for you?", tr: "Bu kelimelerden hangisi senin için en zorduydu?", simple: "Which word was difficult?", help: "Hangi kelimenin zor olduğunu soruyor.", ex: `"${words[0].en}" was the most difficult.`, ack: ["Thanks! Let's practice it again soon."] });
  return { id: "kelimelerim", t: "Kelimelerimle konuş", d: "Tekrar listendeki ve derslerdeki kelimelerle kişisel sorular", role: "Öğretmenin", roleEn: "teacher", meJob: "I'm your English teacher.", pat: [], noFollow: true, turns, words, empty: !words.length };
}
