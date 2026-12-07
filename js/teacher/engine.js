// Sesli öğretmenin konuşma motoru (kural tabanlı, yapay zekâ DEĞİL).
// Tarayıcıdan bağımsızdır: metin alır, metin döndürür. Ses tanıma ve seslendirme ayrı servislerdedir.
// Ne yapar: senaryodaki soruları sırayla sorar; cevaptan isim, şehir, meslek gibi bilgileri anahtar kelimeyle çıkarır;
// "anlamadım", "tekrar", "yavaş", Türkçe cevap gibi durumları tanır; sık gramer hatalarını konuşmayı kesmeden düzeltir;
// "benden sonra tekrar et" adımında söyleneni beklenen cümleyle karşılaştırır. Cevabın anlamını gerçekten anlayamaz.
import { grammarCheck, compare, hint } from "../speakcheck.js";
import { clean } from "./textutil.js";
import { answerBack, onlyQuestion, topicOf, followTurn, reflect, freeTopic, topicTurns, chooseTurn, moreTurn, offerTurn, FREE_TOPICS, FREE_LIST, SWITCH, SURPRISE, TOPIC_KEYS, rng, vary, bridgeQ } from "./talk.js";
export { clean };

/* ---------- Yardımcılar ---------- */
const wordsOf = s => clean(s).split(" ").filter(Boolean);
const cap = s => s.replace(/(^|\s)\p{L}/gu, m => m.toUpperCase());
const pick = (arr, k) => arr[((k % arr.length) + arr.length) % arr.length];

// Seviye: tamamlanan ders sayısına göre (1 = A1-A2, 2 = B1, 3 = B2 ve üstü)
export const levelOf = doneCount => doneCount >= 60 ? 3 : doneCount >= 30 ? 2 : 1;
export const LEVEL_NAME = { 1: "Başlangıç (A1–A2)", 2: "Orta (B1)", 3: "İleri (B2)" };

const NUMW = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, a: 1, an: 1, single: 1, couple: 2 };
// İsim ya da yer sanılmaması gereken sık kelimeler
const COMMON = new Set("fine good great ok okay ready sorry happy tired busy here there not very so really sure well bad new old living working student teacher doctor engineer worker married single".split(" "));
const STOP = new Set("i im i'm am is are my name the a an it it's its from in to and yes no hi hello hey thanks thank you okay ok so well call me this".split(" "));
const JOBS = "engineer|electrical engineer|teacher|doctor|student|nurse|driver|technician|manager|worker|electrician|operator|architect|accountant|lawyer|developer|programmer|designer|cook|chef|waiter|police officer|farmer|soldier|officer|pharmacist|dentist|mechanic|salesman|secretary";
const MEAL_WORDS = /\b(soup|salad|chicken|steak|fish|pasta|pizza|burger|meatballs|rice|fries|kebab|lamb|vegetables|sandwich|beef|cheese)\b/;

/* ---------- Bilgi çıkarma ---------- */
export function extract(slot, said, scen = {}) {
  const t = clean(said), w = wordsOf(said);
  if (slot === "name") {
    const m = t.match(/\b(?:name is|name's|i am|i'm|call me|it's|this is|under)\s+([\p{L}']+)(?:\s+([\p{L}']+))?/u);
    if (m && !STOP.has(m[1]) && !COMMON.has(m[1])) return cap(m[1]);
    const rest = w.filter(x => !STOP.has(x) && !COMMON.has(x));
    if (w.length <= 2 && rest.length === 1 && rest[0].length >= 2) return cap(rest[0]);
    return null;
  }
  if (slot === "place") {
    const m = t.match(/\b(?:from|in|live in|near)\s+([\p{L}]+(?:\s[\p{L}]+)?)/u);
    if (m) { const p = m[1].split(" ").filter(x => !STOP.has(x) && !COMMON.has(x) && !/^(turkey|the|south|north|east|west|city|town)$/.test(x)); if (p.length) return cap(p[0]); }
    const rest = w.filter(x => !STOP.has(x) && !COMMON.has(x));
    if (w.length <= 2 && rest.length === 1) return cap(rest[0]);
    return null;
  }
  if (slot === "job") {
    const m = t.match(new RegExp(`\\b(${JOBS})s?\\b`));
    if (m) return /^[aeiou]/.test(m[1]) ? `an ${m[1]}` : `a ${m[1]}`;
    const m2 = t.match(/\b(?:i'm an?|i am an?|work as an?)\s+([\p{L}]+(?:\s[\p{L}]+)?)/u);
    return m2 ? (/^[aeiou]/.test(m2[1]) ? `an ${m2[1]}` : `a ${m2[1]}`) : null;
  }
  if (slot === "number") {
    const d = t.match(/\b(\d{1,2})\b/); if (d) return d[1];
    for (const x of w) if (NUMW[x] && x !== "a" && x !== "an") return String(NUMW[x]);
    if (/\bjust me\b|\balone\b|\bonly me\b/.test(t)) return "1";
    return null;
  }
  if (slot === "when") {
    const m = t.match(/\b(today|tomorrow|tonight|this (?:morning|afternoon|evening|weekend)|next week|on (?:monday|tuesday|wednesday|thursday|friday|saturday|sunday)|monday|tuesday|wednesday|thursday|friday|saturday|sunday|at \d{1,2}(?::\d{2})?(?: ?[ap]m| o'clock)?|(?:at )?(?:one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)(?: thirty)?(?: o'clock| ?[ap]m)|\d{1,2}(?::\d{2})? ?(?:[ap]m|o'clock)|(?:in the )?(?:morning|afternoon|evening))\b/);
    return m ? m[1] : null;
  }
  if (slot === "symptom") { const m = t.match(/\b(headache|fever|cough|sore throat|stomach ache|stomachache|toothache|back pain|cold|flu|tired|dizzy|pain)\b/); return m ? m[1] : null; }
  if (slot === "drink") { const m = (scen.drinks || []).find(d => new RegExp(`\\b${d}\\b`).test(t)); return m || null; }
  if (slot === "food") { const m = (scen.menu || []).find(d => new RegExp(`\\b${d}\\b`).test(t)) || (t.match(MEAL_WORDS) || [])[1]; return m || null; }
  if (slot === "item") { const m = (scen.items || []).find(d => new RegExp(`\\b${d.replace("-", "[- ]?")}\\b`).test(t)); return m || null; }
  if (slot === "color") { const m = (scen.colors || []).find(d => new RegExp(`\\b${d}\\b`).test(t)); return m || null; }
  return null;
}
export const isYes = t => /\b(yes|yeah|yep|sure|of course|i do|i have|i am|i'd love|please|okay|ok|definitely|certainly)\b/.test(t);
export const isNo = t => /\b(no|nope|not|don't|haven't|never|i'm fine|no thanks)\b/.test(t);

/* ---------- Özel durumlar ---------- */
const META = {
  understand: /\b(i don't understand|i didn't understand|i do not understand|don't understand|what do you mean|what does it mean|anlamad|anlamıyorum|anlamıyom|türkçe|turkish|explain|help me|yardım)\b/,
  repeat: /^(sorry|pardon|what|come again|again|repeat|say again|can you repeat|could you repeat|repeat please|one more time|tekrar|ne)( please| that| it| again)*$|\b(can you repeat|could you repeat|say that again|repeat that|tekrar et|tekrarla)\b/,
  slow: /\b(slow|slowly|slower|yavaş)\b/,
  dunno: /\b(i don't know|i do not know|no idea|i'm not sure what|bilmiyorum)\b/
};
const TR_CHARS = /[çğışöü]/i, TR_WORDS = /\b(ben|sen|evet|hayır|nasıl|merhaba|tamam|teşekkür|benim|adım|değil|yok|var|bir|ve|ama|çok|iyiyim)\b/;
export const looksTurkish = said => TR_CHARS.test(said) && TR_WORDS.test(clean(said)) || /\b(evet|hayır|merhaba|teşekkürler|iyiyim|bilmiyorum)\b/.test(clean(said));

/* ---------- Oturum ---------- */
// ctx: { level, patterns: [[en, ok, tr], …], lessonWords: [{en, tr, exEn}], knownWords: [..], seed }
export function createSession(script, ctx = {}) {
  const level = ctx.level || 1;
  const turns = buildTurns(script, ctx).filter(t => !t.lvl || t.lvl <= level);
  return { script, ctx, level, turns, i: 0, tries: 0, help: 0, slots: {}, log: [], corrections: [], pron: [], praised: new Set(), answered: 0, done: false, fu: 0, usedTopics: new Set(), topics: new Set(),
    rand: rng(ctx.rseed ?? (Date.now() ^ Math.floor(Math.random() * 1e9))), recent: [], utter: [], fixResults: [], wordUse: [], offered: new Set(), curTopic: null, phrases: [] };
}
function buildTurns(script, ctx) {
  const pats = (ctx.patterns || []).filter(p => p[0].split(" ").length <= 8 && !/[\/…]/.test(p[0]));
  let k = ctx.seed || 0;
  return script.turns.map(t => {
    if (!t.pat) return t;
    if (!pats.length) return null;
    const p = pick(pats, k++);
    return { repeat: p[0], q: `Let's practice a useful phrase. Say after me: "${p[0]}"`, tr: `Faydalı bir kalıp çalışalım. Benden sonra tekrar et: "${p[0]}" (${p[2]})`, help: `"${p[0]}" cümlesini tekrar et. Anlamı: ${p[2].replace(/[.!?]$/, "")}. Okunuşu: ${p[1]}`, ex: p[0], ok: p[1] };
  }).filter(Boolean);
}
const cur = s => s.turns[s.i];
function ask(t) { return { en: t.q, tr: t.tr, expect: t.repeat || null, example: t.ex || null, help: t.help || null }; }

export function opening(s) {
  const t = cur(s), role = s.script.roleEn ? ` I'm your ${s.script.roleEn} today.` : "";
  const intro = s.script.id === "ders" ? "" : `Let's practice!${role} `;
  const r = { ...ask(t), en: intro + t.q, tr: (s.script.id === "ders" ? "" : "Hadi pratik yapalım! ") + t.tr, kind: "ask" };
  s.log.push({ who: "t", ...r });
  return r;
}

// Kullanıcının cümlesine cevap. said: tanınan metin; alts: tanıma alternatifleri (tekrar adımında en iyisi seçilir)
export function respond(s, said, alts = []) {
  if (s.done) return { en: "", done: true };
  const t = cur(s), text = clean(said);
  s.log.push({ who: "u", text: said });
  const out = r => { s.log.push({ who: "t", ...r }); return r; };

  if (!text) return out({ en: "Sorry, I didn't hear anything. Can you try again?", tr: "Bir şey duyamadım. Tekrar dener misin?", kind: "retry" });

  // Anlamadım: önce daha basit İngilizce, sonra Türkçe (başlangıç seviyesinde ikisi birden)
  if (META.understand.test(text)) {
    s.help++;
    const turkish = s.help >= 2 || s.level === 1;
    return out({ en: t.repeat ? `Listen and repeat: "${t.repeat}"` : (t.simple || t.q), slow: true, tr: t.tr, note: turkish ? `${t.help || ""}${t.ex ? ` Örnek: "${t.ex}"` : ""}` : null, showTr: turkish, kind: "help", example: t.ex });
  }
  if (META.slow.test(text) && text.split(" ").length <= 6) return out({ en: t.repeat ? `"${t.repeat}"` : t.q, slow: true, tr: t.tr, kind: "repeat" });
  if (META.repeat.test(text)) return out({ en: t.repeat ? `Again: "${t.repeat}"` : t.q, slow: true, tr: t.tr, kind: "repeat" });
  s.utter.push({ text: said, tr: looksTurkish(said) });
  if (looksTurkish(said)) {
    return out({ en: `Let's try it in English! You can say: "${t.ex}"`, tr: `Hadi İngilizce deneyelim! Şöyle diyebilirsin: "${t.ex}"`, note: `İngilizce söylemeyi dene. ${t.help || ""}`, showTr: true, kind: "english", example: t.ex });
  }
  if (!t.repeat && META.dunno.test(text) && text.split(" ").length <= 6) {
    s.tries++;
    if (s.tries < 2) return out({ en: `No problem! You can say: "${t.ex}". Now you try.`, tr: `Sorun değil! Şöyle diyebilirsin: "${t.ex}". Şimdi sen dene.`, note: t.help, kind: "model", example: t.ex });
  }

  // Öğrenci öğretmene soru sorduysa ("And you?", "Where are you from?") önce öğretmen kendi cevabını verir
  const meAns = t.repeat ? null : answerBack(s, said, t.q);
  if (meAns && onlyQuestion(said)) return out({ en: `${meAns} ${t.choose || t.more ? t.q : "And you? " + t.q}`, tr: t.tr, kind: "back", example: t.ex });

  // Hatalarımı çalış: aynı hata yeniden yapılıyor mu?
  if (t.fix) {
    const n = text.split(" ").length, origRule = grammarCheck(t.fix.text).some(x => x.why === t.fix.ruleId);
    const ok = n >= 2 && (origRule ? !grammarCheck(said).some(x => x.why === t.fix.ruleId) : compare(t.ex, said).errors <= 1);
    if (ok) { s.answered++; s.fixResults.push({ m: t.fix, ok: true, said }); return out(next(s, vary(s, ["That's correct now! Well done.", "Perfect! You fixed it.", "Yes, that's right! Great job.", "Exactly right. Nice work!"]), null)); }
    s.tries++;
    if (s.tries >= 2) { s.answered++; s.fixResults.push({ m: t.fix, ok: false, said }); return out(next(s, `Good try. The correct way is: "${t.ex}" Let's keep going.`, `Doğrusu: "${t.ex}". ${t.fix.ruleId}`)); }
    return out({ en: `Not quite. Listen: "${t.ex}" Now you try.`, tr: `Tam değil. Dinle ve tekrar dene: "${t.ex}"`, note: `${t.fix.ruleId} ${t.fix.corrected || ""}`.trim(), kind: "fix", example: t.ex, expect: t.ex });
  }

  // Serbest sohbet: konu seçimi, konu değiştirme, konu önerme, başka konu ister misin
  if (s.script.free && !t.repeat) {
    const k = freeTopic(said), ct = clean(said);
    const fresh = () => { const left = TOPIC_KEYS().filter(x => !s.topics.has(x)); return left.length ? left[Math.floor(s.rand() * left.length)] : "hobbies"; };
    const go = (key, lead) => { s.topics.add(key); s.curTopic = key; s.answered++; s.turns.splice(s.i + 1, Infinity, ...topicTurns(key), moreTurn()); return out(next(s, `${lead} Let's talk about ${FREE_TOPICS[key].name}.`, null)); };
    if (t.choose || (SWITCH.test(ct) && (k || SURPRISE.test(ct)))) {
      if (SURPRISE.test(ct) && !k) return go(fresh(), "Okay, I'll choose!");
      if (!k && s.tries < 1) { s.tries++; return out({ en: `Please choose one topic: ${FREE_LIST}. Or say "you choose".`, tr: "Lütfen bir konu seç ya da \"you choose\" de.", note: "Örneğin: \"Let's talk about food.\"", kind: "full", example: "Let's talk about food." }); }
      return go(k || fresh(), t.choose ? "Great!" : "Sure!");
    }
    if (SWITCH.test(ct) && !t.more && !t.offer) { s.answered++; s.turns.splice(s.i + 1, Infinity, chooseTurn(true)); return out(next(s, "Sure, let's change the topic.", null)); }
    if (t.offer) {
      s.answered++;
      if (isYes(ct) && !/\b(no|not now|later)\b/.test(ct)) return go(t.offer, "Great!");
      return out(next(s, "Okay, let's continue.", null));
    }
    if (t.more) {
      s.answered++;
      if (SURPRISE.test(ct)) return go(fresh(), "Okay, I'll choose!");
      if (isNo(ct) && !k && !isYes(ct.replace(/\bno\b/, ""))) return out(next(s, "Okay!", null));
      if (s.topics.size >= 4) return out(next(s, "We talked about a lot today!", null));
      if (k) return go(k, "Great!");
      s.turns.splice(s.i + 1, Infinity, chooseTurn(true));
      return out(next(s, "", null));
    }
    // Cevapta başka bir konudan bahsedildiyse bir kez öner (konu sonundaki soruya kadar)
    if (k && k !== s.curTopic && !s.topics.has(k) && !s.offered.has(k) && s.curTopic && s.turns.slice(s.i + 1).some(x => !x.more)) {
      s.offered.add(k); s.turns.splice(s.i + 1, 0, offerTurn(k));
    }
  }

  // "Benden sonra tekrar et" adımı: kelime kelime karşılaştırma ve somut ipucu (puan yok)
  if (t.repeat) {
    const cands = [said, ...alts].filter(Boolean);
    const best = cands.reduce((a, b) => compare(t.repeat, b).errors < compare(t.repeat, a).errors ? b : a, cands[0]);
    const c = compare(t.repeat, best);
    const subs = c.ops.filter(o => o.t === "sub"), miss = c.ops.filter(o => o.t === "miss");
    if (c.exact) { s.answered++; s.phrases.push({ en: t.repeat, ok: t.ok, ok2: true }); return out(next(s, vary(s, "repeatOk"), null)); }
    s.tries++;
    const okN = c.ops.filter(o => o.t === "ok").length, total = c.ops.filter(o => o.t !== "extra").length;
    const different = okN / Math.max(1, total) < 0.4;
    const fb = different
      ? [{ word: t.repeat, heard: best, tip: "Farklı bir cümle duyuldu, bu yüzden kelime kelime yorum yapamıyorum. Önce cümleyi yavaş dinle, sonra aynı cümleyi tekrar et." }]
      : [...subs.map(o => ({ word: o.e, heard: o.s, tip: hint(o) })), ...(miss.length ? [{ word: miss.map(o => o.e).join(", "), heard: "", tip: `Şu kelime${miss.length > 1 ? "ler" : ""} duyulmadı: ${miss.map(o => o.e).join(", ")}. Küçük kelimeleri de yutmadan söyle.` }] : [])];
    if (!different) s.pron.push(...fb.map(f => ({ ...f, phrase: t.repeat })));
    if (s.tries >= 2) { s.answered++; s.phrases.push({ en: t.repeat, ok: t.ok, ok2: false }); return out(next(s, "Good effort! Let's keep going.", null, fb, best)); }
    return out({ en: vary(s, "repeatAgain", t.repeat), tr: `Neredeyse! Tekrar dinle ve bir kez daha dene.`, fb, heard: best, expect: t.repeat, kind: "pron" });
  }

  // Soru adımı: gramer düzeltmesi (konuşmayı kesmeden) + cevabı tanıma
  const issues = grammarCheck(said);
  let tip = null, note = null;
  if (issues.length) {
    const g = issues[0], right = (g.fix.match(/değil "([^"]+)"/) || [])[1];
    tip = right ? `Small tip: we say "${right}".` : "Small grammar tip, look at the note.";
    note = `Küçük düzeltme: "${g.found}" · ${g.why} ${g.fix}`;
    issues.forEach(x => s.corrections.push({ said, found: x.found, why: x.why, fix: x.fix }));
  }
  let slotVal = t.slot ? extract(t.slot, said, s.script) : null;
  if (slotVal) s.slots[t.slot] = slotVal;
  const n = text.split(" ").length;
  const matched = !!slotVal || (t.match ? t.match.test(text) : false) || (t.yn ? (isYes(text) || isNo(text)) : false) || (!t.match && !t.slot && n >= 2) || n >= 4;
  if (!matched && s.tries < 1) {
    s.tries++;
    return out({ en: [tip, t.word ? `Try to use the word "${t.word.en}". For example: "${t.ex}"` : vary(s, "full", t.ex)].filter(Boolean).join(" "), tr: `Tam bir cümleyle söyleyebilir misin? Örnek: "${t.ex}"`, note, kind: "full", example: t.ex });
  }
  s.answered++;
  if (t.word) s.wordUse.push({ w: t.word, used: !!(t.match && t.match.test(text)), said });
  // Programdan bir kelime kullandıysa övgü (oturumda kelime başına bir kez)
  let praise = null;
  for (const w of s.ctx.knownWords || []) { if (!s.praised.has(w) && new RegExp(`\\b${w.replace(/[^a-z' ]/g, "")}\\b`).test(text)) { s.praised.add(w); praise = `Nice, you used "${w}" from your lessons!`; break; } }
  // Tepki seçimi: evet/hayır sorusunda cevaba göre (ack[0] evet, ack[1] hayır); bilgi yakalandıysa onu kullanan tepki
  const acks = t.ack || null;
  let ack;
  if (!acks) ack = vary(s, "ack");
  else if (t.yn && acks.length > 1 && (isYes(text) || isNo(text))) ack = isNo(text) && !isYes(text.replace(/\bnot bad\b/, "")) ? acks[1] : acks[0];
  else if (slotVal) ack = acks.find(a => a.includes(`{${t.slot}}`)) || pick(acks, s.answered);
  else { const plain = acks.filter(a => !/\{/.test(a)); ack = plain.length ? vary(s, plain) : vary(s, "ack"); }
  if (t.slot && slotVal) ack = ack.replace(`{${t.slot}}`, slotVal);
  ack = ack.replace(/\{\w+\}/g, "").replace(/\s+([!.,])/g, "$1");
  const generic = !slotVal && !(t.yn && (isYes(text) || isNo(text)));
  // Cevaptaki konuya göre bir ek soru (oturumda en çok 2-3 kez, art arda değil)
  let followed = false;
  if (!t.fu && !t.choose && !t.more && !s.script.noFollow && s.fu < (s.level === 1 ? 2 : 3)) {
    const tp = topicOf(said, s.usedTopics), nx = s.turns[s.i + 1];
    const rest = s.turns.slice(s.i + 1).filter(x => x.q);
    if (tp && !(nx && nx.repeat) && !rest.some(x => x.q === tp.q || tp.re.test(clean(x.q)))) { s.usedTopics.add(tp.k); s.fu++; s.turns.splice(s.i + 1, 0, followTurn(tp)); if (generic) ack = tp.c; followed = true; }
  }
  // Söyleneni yansıtma ("You love cooking? That's great!"): genel tepkilerin bir kısmında, hata yoksa
  if (!followed && generic && !t.word && !issues.length && s.rand() < 0.5) { const r = reflect(said); if (r) ack = `${r} ${vary(s, "reflectTail")}`; }
  // Öğrenci hem cevap verip hem soru sorduysa ("I'm fine, and you?") öğretmenin kendi cevabı tepkinin yerini alır
  return out(next(s, [meAns || ack, tip, praise].filter(Boolean).join(" ").replace(/^./, c => c.toUpperCase()), note));
}

function next(s, lead, note, fb, heard) {
  s.i++; s.tries = 0; s.help = 0;
  if (s.i >= s.turns.length) {
    s.done = true;
    return { en: `${lead} That's the end of our practice. You did a great job today. See you next time!`, tr: "Pratiğimizin sonu. Bugün çok iyi iş çıkardın. Bir dahaki sefere görüşürüz!", note, fb, heard, done: true, kind: "end" };
  }
  const t = cur(s);
  return { ...ask(t), en: `${lead} ${t.fu || t.offer || t.fix || t.word ? t.q : bridgeQ(s, t.q)}`.trim(), note, fb, heard, kind: "ask" };
}

// Oturum özeti: ilerleme kaydına yazılacak bilgiler
export function summary(s) {
  return { scenario: s.script.id, turns: s.turns.length, answered: s.answered, corrections: s.corrections, pron: s.pron, usedWords: [...s.praised], finished: s.done,
    utter: s.utter, fixResults: s.fixResults, wordUse: s.wordUse, topics: [...s.topics], phrases: s.phrases, stats: speechStats(s.utter) };
}
// Konuşma istatistikleri (rapor için): cümle sayısı, kelime sayısı, ortalama uzunluk, kelime çeşitliliği, geçmiş zaman, soru sorma
const IRREG = /\b(went|was|were|had|did|saw|ate|drank|made|got|came|took|bought|met|left|felt|found|gave|told|thought|knew|spoke|wrote|read|ran|swam|slept|sat|stood|won|lost|paid|sent|spent|taught|understood|woke)\b/;
export function speechStats(utter = []) {
  const en = utter.filter(u => !u.tr).map(u => clean(u.text)).filter(Boolean);
  const words = en.flatMap(t => t.split(" ")), uniq = new Set(words.filter(w => w.length > 2));
  const orig = utter.filter(u => !u.tr).map(u => String(u.text || "").trim()).filter(Boolean);
  const longest = orig.reduce((a, b) => b.split(/\s+/).length > a.split(/\s+/).length ? b : a, "");
  return {
    sentences: en.length, words: words.length, avg: en.length ? Math.round(words.length / en.length * 10) / 10 : 0,
    full: en.filter(t => t.split(" ").length >= 4).length, unique: uniq.size, longest,
    past: en.filter(t => /\b\w{2,}ed\b/.test(t) || IRREG.test(t)).length,
    questions: utter.filter(u => /\?\s*$/.test(u.text) || /^(what|where|how|do|are|did|can|who|when|which|why|is|would)\b.*\byou\b/.test(clean(u.text))).length,
    turkish: utter.filter(u => u.tr).length
  };
}

/* ---------- Bugünün dersi senaryosu (programdan üretilir) ---------- */
export function lessonScript(day, L, words) {
  const stem = w => w.toLowerCase().replace(/(ing|ed|es|s)$/, "");
  const turns = [{ q: `Hi! Today we practice your lesson for day ${day}. Are you ready?`, tr: `Merhaba! Bugün ${day}. günün dersini çalışıyoruz: ${L.t}. Hazır mısın?`, simple: "Are you ready? Yes or no?", help: "Hazır olup olmadığını soruyor. 'Yes, I'm ready!' de.", ex: "Yes, I'm ready!", yn: true, ack: ["Great, let's start!"] }];
  words.slice(0, 3).forEach(w => turns.push({
    q: `Make a sentence with the word "${w.en}".`, tr: `"${w.en}" (${w.tr}) kelimesiyle bir cümle kur.`, simple: `Use "${w.en}" in a sentence. For example: ${w.exEn}`,
    help: `"${w.en}" ${w.tr} demek. Bu kelimeyi kullanarak kısa bir cümle söyle.`, ex: w.exEn, match: new RegExp(`\\b${stem(w.en).replace(/[^a-z' ]/g, "")}`), ack: ["Great sentence!", "Good job!", "Nice sentence!"]
  }));
  (L.n || []).slice(0, 2).forEach(p => turns.push({ repeat: p[0], q: `Now say after me: "${p[0]}"`, tr: `Şimdi benden sonra tekrar et: "${p[0]}" (${p[1]})`, help: `"${p[0]}" cümlesini tekrar et. Anlamı: ${p[1]}. Okunuşu: ${p[2]}`, ex: p[0] }));
  turns.push({ q: "What did you learn today? Tell me one thing.", tr: "Bugün ne öğrendin? Bir şey söyle.", simple: "One new word or sentence from today?", help: "Bugün öğrendiğin bir kelimeyi ya da cümleyi söyle.", ex: `I learned the word "${(words[0] || { en: "hello" }).en}".`, ack: ["Excellent!"] });
  return { id: "ders", t: `Bugünün dersi (Gün ${day})`, d: L.t, role: "", roleEn: "", pat: [], turns, noFollow: true };
}
