// Konuşma analizi: tarayıcının konuşma tanıması (Web Speech API) ile söyleneni yazıya çevirir,
// beklenen cümleyle kelime kelime karşılaştırır ve Türkçe konuşanların sık yaptığı gramer hatalarını arar.
import { esc, norm, ICON, toast } from "./ui.js";
import { speak } from "./speech.js";
import { state, save, markActive } from "./store.js";

const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
export const scOk = () => !!SR;

/* ---------- Karşılaştırma ---------- */
const NUM = { "0": "zero", "1": "one", "2": "two", "3": "three", "4": "four", "5": "five", "6": "six", "7": "seven", "8": "eight", "9": "nine", "10": "ten", "11": "eleven", "12": "twelve", "15": "fifteen", "20": "twenty", "30": "thirty", "50": "fifty", "100": "hundred" };
function words(s) {
  return norm(String(s).replace(/[-–—/]/g, " ").replace(/[↗↘]/g, ""))
    .replace(/\bok\b/g, "okay").replace(/\bmr\b/g, "mister").replace(/\bms\b/g, "miss")
    .split(" ").filter(Boolean).map(w => NUM[w] || w.replace(/^'+|'+$/g, ""));
}
function similar(a, b) {
  if (a === b) return 1;
  const m = a.length, n = b.length; if (!m || !n) return 0;
  const d = Array.from({ length: m + 1 }, (_, i) => [i, ...Array(n).fill(0)]);
  for (let j = 1; j <= n; j++) d[0][j] = j;
  for (let i = 1; i <= m; i++) for (let j = 1; j <= n; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return 1 - d[m][n] / Math.max(m, n);
}
// Kelime hizalaması (düzenleme mesafesi): ok / sub / miss / extra
export function compare(expected, said) {
  // Cümle ortasındaki özel isimler (Hasan, Osmaniye…) tanımada farklı yazılabilir; yalnızca duyulan kelime benziyorsa esnek sayılır
  const names = new Set(String(expected).split(/\s+/).slice(1).map(w => w.replace(/[^\p{L}']/gu, "")).filter(w => /^\p{Lu}\p{Ll}+$/u.test(w) && w !== "I").map(w => w.toLowerCase()));
  const E = words(expected), S = words(said);
  const m = E.length, n = S.length, D = [];
  for (let i = 0; i <= m; i++) { D[i] = []; for (let j = 0; j <= n; j++) D[i][j] = i === 0 ? j : j === 0 ? i : 0; }
  for (let i = 1; i <= m; i++) for (let j = 1; j <= n; j++) {
    const same = E[i - 1] === S[j - 1] || (names.has(E[i - 1]) && similar(E[i - 1], S[j - 1]) >= 0.34);
    D[i][j] = Math.min(D[i - 1][j - 1] + (same ? 0 : 1), D[i - 1][j] + 1, D[i][j - 1] + 1);
  }
  const ops = []; let i = m, j = n;
  while (i > 0 || j > 0) {
    if (i > 0 && j > 0) {
      const same = E[i - 1] === S[j - 1] || (names.has(E[i - 1]) && similar(E[i - 1], S[j - 1]) >= 0.34);
      if (D[i][j] === D[i - 1][j - 1] + (same ? 0 : 1)) { ops.unshift(same ? { t: "ok", e: E[i - 1], s: S[j - 1], name: E[i - 1] !== S[j - 1] } : { t: "sub", e: E[i - 1], s: S[j - 1] }); i--; j--; continue; }
    }
    if (i > 0 && D[i][j] === D[i - 1][j] + 1) { ops.unshift({ t: "miss", e: E[i - 1] }); i--; }
    else { ops.unshift({ t: "extra", s: S[j - 1] }); j--; }
  }
  // Puan yok: yalnızca kaç kelimenin farklı duyulduğu (en iyi tanıma alternatifini seçmek için)
  const errors = ops.filter(o => o.t !== "ok").length;
  return { ops, errors, exact: m > 0 && errors === 0 };
}

// Farklı duyulan kelime için olası neden ve somut ipucu.
// Kesin hüküm değildir: yalnızca tanımanın yazdığı kelimeyle beklenen kelimenin farkına bakar, sesi ölçmez.
export function hint(o) {
  const e = o.e, s = o.s || "";
  if (/th/.test(e) && !/th/.test(s)) return `"${e}" kelimesindeki th sesi farklı duyulmuş olabilir. Dilinin ucunu üst ve alt dişlerinin arasına hafifçe koy, havayı dişlerin arasından üfle ve tekrar dene.`;
  if (/^w/.test(e) && /^v/.test(s)) return `"${e}" kelimesinin başındaki w sesi v gibi duyulmuş olabilir. Dudaklarını öne doğru yuvarla; üst dişlerin dudağına değmesin.`;
  if (/^v/.test(e) && /^w/.test(s)) return `"${e}" kelimesinin başındaki v sesi w gibi duyulmuş olabilir. Üst dişlerini alt dudağına hafifçe değdir.`;
  if (/ed$/.test(e) && s && !/ed$|d$|t$/.test(s)) return `"${e}" kelimesinin sonundaki -ed eki duyulmamış olabilir. Kelimenin sonunu yutmadan, net bitir.`;
  if (/s$/.test(e) && s && !/s$/.test(s) && e.slice(0, -1) === s) return `"${e}" kelimesinin sonundaki -s duyulmamış olabilir. Sondaki s sesini belirgin söyle.`;
  if (/r/.test(e) && similar(e.replace(/r/g, ""), s.replace(/r/g, "")) > .8) return `"${e}" kelimesindeki r sesi farklı duyulmuş olabilir. Dil ucunu damağa değdirmeden geriye doğru kıvır.`;
  if (similar(e, s) >= .6) return `"${e}" benzer bir kelime gibi duyuldu. Doğrusunu yavaş dinle; vurguya ve sesli harfe dikkat ederek tekrar et.`;
  return `"${e}" farklı bir kelime gibi duyuldu. Önce yavaş dinle, sonra kelimeyi tek başına, ardından cümle içinde söyle.`;
}

/* ---------- Türkçe konuşanların sık hataları ---------- */
const V = "work|like|want|go|live|need|know|speak|make|take|come|have|do|play|watch|drink|eat|study|think|say|get|feel|see|love|drive";
const VS = "works|likes|wants|goes|lives|needs|knows|speaks|makes|takes|comes|has|does|plays|watches|drinks|eats|studies|thinks|says|gets|feels|sees|loves|drives";
const VPAST = "went|saw|came|took|had|made|said|bought|ate|knew|got|told|gave|found|thought|wanted|worked|called|liked|did|drank|wrote|met|left";
const JOBS = "engineer|teacher|doctor|student|nurse|driver|technician|manager|worker|electrician|operator|architect";
function rx(src) { try { return new RegExp(src, "i"); } catch (e) { return null; } }
const RULES = [
  [`\\b(i am|i'm|you are|you're|we are|we're|they are|they're|he is|he's|she is|she's) (agree|disagree|${V})\\b`, "be fiili (am/is/are) ile yalın fiil birlikte kullanılmaz.", "\"I am agree\" değil \"I agree\"; \"I am work\" değil \"I work\" ya da \"I'm working\"."],
  [`\\b(he|she|it) don't\\b`, "he/she/it ile olumsuz doesn't olur.", "\"She don't\" değil \"She doesn't\"."],
  [`\\b(doesn't|does not|does) (${VS})\\b`, "does/doesn't'tan sonra fiil -s almaz.", "\"doesn't works\" değil \"doesn't work\"."],
  [`\\b(didn't|did not|did) (${VPAST})\\b`, "did/didn't'ten sonra fiil yalın kalır; geçmiş iki kez işaretlenmez.", "\"didn't went\" değil \"didn't go\"."],
  [`(?<!\\b(?:did|does|do|can|could|will|would|should|must|might|may|let|make|made|to|didn't|doesn't|won't|can't|cannot|i|you|we|they|and|help|see|saw|watch|hear)\\s)\\b(he|she|it) (${V})\\b`, "he/she/it ile geniş zamanda fiil -s alır.", "\"She work\" değil \"She works\"."],
  [`\\b(can|could|should|must|will|would|might|may) to\\b`, "Modal fiillerden (can, should, must…) sonra to gelmez.", "\"I can to go\" değil \"I can go\"."],
  [`\\bmore (cheaper|bigger|better|faster|smaller|easier|older|taller|longer|harder|higher|worse|nicer|cheaper)\\b`, "-er almış sıfatın önüne more gelmez.", "\"more cheaper\" değil \"cheaper\"."],
  [`\\bsince (\\d+|one|two|three|four|five|six|seven|eight|nine|ten|a few|many) (years|months|weeks|days|hours)\\b`, "Süre için for, başlangıç noktası için since kullanılır.", "\"since five years\" değil \"for five years\"."],
  [`\\bbefore (\\d+|one|two|three|four|five|six|seven|eight|nine|ten|a few) (years|months|weeks|days|hours)\\b`, "\"… önce\" için ago kullanılır ve süreden sonra gelir.", "\"before two years\" değil \"two years ago\"."],
  [`\\b(i|you|he|she|we|they) (${JOBS})\\b`, "Cümlede fiil eksik: be fiili gerekir.", "\"I engineer\" değil \"I'm an engineer\"."],
  [`\\b(i am|i'm|he is|he's|she is|she's|you are|you're) (${JOBS})\\b`, "Tekil meslekten önce a/an gelir.", "\"I'm engineer\" değil \"I'm an engineer\"."],
  [`\\ba (engineer|apple|hour|interesting|old|office|idea|electrical|honest|orange|egg|electrician|operator|architect)\\b`, "Sesli harf sesiyle başlayan kelimeden önce an gelir.", "\"a engineer\" değil \"an engineer\"."],
  [`\\ban (university|car|book|house|job|european|one|uniform|company|factory)\\b`, "Sessiz sesle başlayan kelimeden önce a gelir.", "\"an university\" değil \"a university\"."],
  [`\\b(informations|advices|furnitures|peoples|equipments|knowledges)\\b`, "Bu isim sayılamaz ya da zaten çoğuldur; -s almaz.", "\"informations\" değil \"information\"; \"peoples\" değil \"people\"."],
  [`\\b(an information|an advice|a information|a advice)\\b`, "information ve advice sayılamaz; a/an almaz.", "\"an information\" değil \"some information\"."],
  [`\\b(where|what|when|why|how) (you|he|she|they|we) (${V})\\b`, "Soru kelimesinden sonra yardımcı fiil (do/does/did) eksik.", "\"Where you work?\" değil \"Where do you work?\"."],
  [`\\bsaid (me|him|her|us|them)\\b`, "say kişiyle kullanılmaz; kişiyle tell kullanılır.", "\"He said me\" değil \"He told me\"."],
  [`\\bin (home|work)\\b`, "home ve work ile at kullanılır.", "\"in home\" değil \"at home\"."],
  [`\\bin (monday|tuesday|wednesday|thursday|friday|saturday|sunday)s?\\b`, "Günlerle on kullanılır.", "\"in Monday\" değil \"on Monday\"."],
  [`\\b(on|in|at) (next|last) (week|month|year|monday|friday|weekend)\\b`, "next/last önünde edat kullanılmaz.", "\"on next week\" değil \"next week\"."],
  [`\\bi have (\\d+|twenty|thirty|forty|fifty)( years)?\\b(?! (of|years of))`, "Yaş be fiiliyle söylenir.", "\"I have 30 years\" değil \"I'm 30 (years old)\"."],
  [`\\bhow (is|was) (it|he|she|the \\w+|your \\w+) like\\b`, "like ile soru what ile kurulur.", "\"How is it like?\" değil \"What is it like?\"."],
  [`\\b(you|we|they) was\\b`, "you/we/they ile was değil were kullanılır.", "\"They was\" değil \"They were\"."],
  [`(?<!\\bif\\s)\\b(he|she|it) were\\b`, "he/she/it ile geçmişte was kullanılır.", "\"He were\" değil \"He was\" (\"If I were you\" kalıbı hariç)."],
  [`\\b(i|we|they|you) (is)\\b`, "I/we/they/you ile is kullanılmaz.", "\"They is\" değil \"They are\"; \"I is\" değil \"I am\"."],
  [`\\bi (are|is)\\b`, "I ile am kullanılır.", "\"I are\" değil \"I am\"."],
  [`\\b(enjoy|finish|mind|avoid|keep) to \\w+`, "Bu fiillerden sonra -ing gelir.", "\"enjoy to cook\" değil \"enjoy cooking\"."],
  // Yalnızca arkasından yalın fiil gelince: "How about seven?", "good at English" doğru cümlelerdir
  [`\\b(would you mind|how about|thanks for|good at|interested in) (go|come|eat|drink|watch|play|meet|have|take|make|do|see|visit|try|get|buy|walk|swim|read|cook|call|stay|start|learn|work|study|travel|help|talk|listen|dance|sing|run|sleep|write|open|close|wait|use|join|send|bring|leave|speak|teach|fix|drive|ride|draw|paint|clean|wash|order|pay|book|rest)\\b`, "Bu kalıplardan sonra fiil -ing alır.", "\"How about go\" değil \"How about going\"."],
  [`\\b(i|you|we|they|he|she) (have|has) (went|saw|did|ate|took|wrote|came|gave|knew)\\b`, "have/has'ten sonra fiilin 3. hali (V3) gelir.", "\"I have went\" değil \"I have gone\"; \"have saw\" değil \"have seen\"."],
  [`\\bmusts?\\b to\\b|\\bmust to\\b`, "must'tan sonra to gelmez.", "\"must to go\" değil \"must go\"."],
  [`\\b(do|does|did) you can\\b`, "can ile do kullanılmaz.", "\"Do you can…?\" değil \"Can you…?\"."],
  [`\\b(yesterday|last (?:night|week|month|year|weekend|summer)|\\w+ (?:days|weeks|years) ago)\\b[^.!?]{0,40}?\\b(i|we|they|you|he|she) (go|come|see|eat|work|buy|do|make|take|get|meet|call|visit|watch|leave|stay|play|drink)\\b`, "Geçmiş zaman ifadesi (yesterday, last…, ago) var ama fiil geniş zamanda.", "\"Yesterday I go\" değil \"Yesterday I went\"."],
  [`\\b(i|we|they|you) (go|come|see|eat|work|buy|make|take|get|meet|call|visit|watch|leave|stay|play)\\b[^.!?]{0,30}?\\b(yesterday|last (?:night|week|month|year|weekend)|ago)\\b`, "Geçmiş zaman ifadesi var ama fiil geniş zamanda.", "\"I go there yesterday\" değil \"I went there yesterday\"."]
].map(([r, why, fix]) => ({ r: rx(r), why, fix })).filter(x => x.r);

export function grammarCheck(text) {
  const t = " " + String(text).toLowerCase().replace(/[’]/g, "'").replace(/[.,!?;:"]/g, " ").replace(/\s+/g, " ") + " ";
  const out = [];
  for (const R of RULES) { const m = t.match(R.r); if (m && !out.some(o => o.why === R.why)) out.push({ found: m[0].trim(), why: R.why, fix: R.fix }); }
  return out;
}

/* ---------- Dinleme ---------- */
let active = null;
export function stopListening() { if (active) try { active.rec.stop(); } catch (e) {} }

export function startCheck(btn) {
  const free = !!btn.dataset.free, expected = btn.dataset.expected || "";
  const host = btn.closest("[data-sc-host]") || btn.closest(".btns")?.parentElement || btn.parentElement;
  let out = host.querySelector(":scope > .scout");
  if (!out) { out = document.createElement("div"); out.className = "scout"; out.setAttribute("aria-live", "polite"); host.appendChild(out); }
  if (active) { const same = active.btn === btn; stopListening(); if (same) return; }
  if (!SR) { out.innerHTML = typedFallback(expected, free, "Bu tarayıcı konuşma tanımayı desteklemiyor (Chrome, Edge ya da Safari kullan). Söylediğini yazarak da kontrol edebilirsin:"); bindTyped(out, expected, free); return; }
  const rec = new SR();
  rec.lang = "en-US"; rec.interimResults = true; rec.maxAlternatives = 3; rec.continuous = free;
  const label = btn.innerHTML; let finals = [], alts = [], interim = "", gotAny = false, errMsg = "";
  active = { rec, btn };
  btn.classList.add("recording"); btn.innerHTML = `${ICON.mic}<span>${free ? "Dinliyorum… bitince dokun" : "Dinliyorum…"}</span>`;
  out.innerHTML = `<p class="sc-live">${free ? "Konuşmaya başla. Bitirince düğmeye tekrar dokun." : "Cümleyi şimdi söyle."}</p>`;
  const timer = setTimeout(() => { try { rec.stop(); } catch (e) {} }, free ? 120000 : 12000);
  rec.onresult = e => {
    interim = "";
    for (let i = e.resultIndex; i < e.results.length; i++) {
      const r = e.results[i];
      if (r.isFinal) { finals.push(r[0].transcript); if (!free) alts = [...r].map(a => a.transcript); }
      else interim += r[0].transcript;
    }
    gotAny = true;
    const live = out.querySelector(".sc-live"); if (live) live.textContent = "Duyulan: " + (finals.join(" ") + " " + interim).trim();
  };
  rec.onerror = e => {
    errMsg = { "not-allowed": "Mikrofona izin verilmedi. Adres çubuğundaki kilit simgesinden mikrofona izin ver.", "service-not-allowed": "Mikrofona izin verilmedi.", "no-speech": "Ses duyamadım. Mikrofona biraz daha yakın ve net konuş.", "network": "Konuşma tanıma internet bağlantısı gerektiriyor.", "audio-capture": "Mikrofon bulunamadı." }[e.error] || "";
  };
  rec.onend = () => {
    clearTimeout(timer); active = null;
    btn.classList.remove("recording"); btn.innerHTML = label;
    const said = (finals.join(" ") || interim).trim();
    if (!said) { out.innerHTML = `<p class="warnbox">${esc(errMsg || "Bir şey duyamadım. Tekrar dene.")}</p>` + typedFallback(expected, free, "Ya da söylediğini yaz:"); bindTyped(out, expected, free); return; }
    // Beklenen cümle varsa tanıma alternatiflerinden en iyi eşleşeni seç
    let best = said;
    if (!free && expected && alts.length > 1) best = alts.reduce((a, b) => compare(expected, b).errors < compare(expected, a).errors ? b : a, said);
    render(out, expected, best.trim(), free, btn);
  };
  try { rec.start(); } catch (e) { active = null; btn.classList.remove("recording"); btn.innerHTML = label; toast("Konuşma tanıma başlatılamadı."); }
}

function typedFallback(expected, free, msg) {
  return `<p class="note">${esc(msg)}</p><form class="tform sc-typed"><input name="a" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="${free ? "Söylediklerini yaz" : "Söylediğin cümle"}" aria-label="Söylediğin"><button class="btn small" type="submit">Kontrol et</button></form>`;
}
function bindTyped(out, expected, free) {
  const f = out.querySelector(".sc-typed"); if (!f) return;
  f.onsubmit = e => { e.preventDefault(); const v = f.elements.a.value.trim(); if (v) render(out, expected, v, free); };
}

function render(out, expected, said, free, btn) {
  const issues = grammarCheck(said);
  let html = `<div class="sc-res"><p class="sc-heard"><span>Duyduğum:</span> “${esc(said)}”</p>`;
  let exact = null;
  if (expected && !free) {
    const r = compare(expected, said); exact = r.exact;
    const subs = r.ops.filter(o => o.t === "sub"), miss = r.ops.filter(o => o.t === "miss"), extra = r.ops.filter(o => o.t === "extra");
    html += `<div class="sc-verdict ${exact ? "good" : ""}">${exact
      ? "Konuşma tanıma cümlenin bütün kelimelerini beklendiği gibi yazdı. Kelimelerin anlaşılır duyuldu."
      : `Cümlenin ${r.ops.filter(o => o.t === "ok").length} kelimesi beklendiği gibi duyuldu; aşağıdaki kelimeler farklıydı. Doğrusunu dinleyip o kelimeleri tekrar dene.`}</div>
    <p class="sc-diff">${r.ops.map(o => o.t === "ok" ? `<span class="w-ok" title="${o.name ? "isim: esnek değerlendirildi" : "doğru"}">${esc(o.e)}</span>` : o.t === "sub" ? `<span class="w-sub" title="Sen: ${esc(o.s)}">${esc(o.e)}<small>${esc(o.s)}</small></span>` : o.t === "miss" ? `<span class="w-miss" title="Eksik">${esc(o.e)}</span>` : `<span class="w-extra" title="Fazla">+${esc(o.s)}</span>`).join(" ")}</p>
    <p class="note sc-legend"><span class="w-ok">doğru</span> <span class="w-sub">yanlış duyuldu</span> <span class="w-miss">eksik</span> <span class="w-extra">+fazla</span></p>`;
    if (subs.length || miss.length || extra.length) {
      html += `<ul class="sc-list">${subs.map(o => `<li><b>${esc(o.e)}</b> yerine <b>${esc(o.s)}</b> duydum. ${esc(hint(o))} <button class="mini-btn" data-say="${esc(o.e)}" data-slow="1">${ICON.play}<span>${esc(o.e)}</span></button></li>`).join("")}
      ${miss.length ? `<li>Eksik kelime${miss.length > 1 ? "ler" : ""}: <b>${miss.map(o => esc(o.e)).join(", ")}</b>. Küçük kelimeleri (a, the, to, is) yutmadan söyle.</li>` : ""}
      ${extra.length ? `<li>Fazladan duyulan: <b>${extra.map(o => esc(o.s)).join(", ")}</b>.</li>` : ""}</ul>`;
    }
  } else {
    const n = said.split(/\s+/).length;
    html += `<p class="note">${n} kelime konuştun. ${n < 25 ? "Daha uzun cevaplar dene: her fikre bir neden ekle (because…) ve bir örnek ver." : "Güzel uzunlukta bir konuşma."}</p>`;
  }
  html += issues.length
    ? `<div class="sc-gram"><h4>Gramer kontrolü: ${issues.length} olası hata</h4><ul>${issues.map(i => `<li><span class="found">“${esc(i.found)}”</span> ${esc(i.why)} <span class="fix">${esc(i.fix)}</span></li>`).join("")}</ul></div>`
    : `<p class="sc-ok">Gramer kontrolü: Türkçe konuşanların sık yaptığı hatalardan hiçbirini bulmadım.</p>`;
  const prompt = free
    ? `İngilizce konuşma pratiği yapıyorum (başlangıç-orta seviye, ana dilim Türkçe). Görev: ${btn?.dataset.task || ""}\nBenim söylediğim (konuşma tanıma ile yazıya çevrildi): "${said}"\nLütfen hatalarımı Türkçe açıkla, her hatanın doğrusunu yaz, sonra aynı şeyi daha doğal Amerikan İngilizcesiyle nasıl söyleyebileceğimi göster.`
    : `İngilizce konuşma pratiği yapıyorum (ana dilim Türkçe). Söylemem gereken cümle: "${expected}"\nBenim söylediğim (konuşma tanıma ile): "${said}"\nFarkları ve olası telaffuz hatalarımı Türkçe açıkla, nasıl düzelteceğimi söyle.`;
  html += `<div class="btns">${expected && !free ? `<button class="mini-btn" data-say="${esc(expected)}">${ICON.play}<span>Doğrusunu dinle</span></button><button class="mini-btn" data-say="${esc(expected)}" data-slow="1">${ICON.slow}<span>Yavaş</span></button>` : ""}
  <a class="mini-btn claude" href="https://claude.ai/new?q=${encodeURIComponent(prompt)}" target="_blank" rel="noopener">Claude'a ayrıntılı analiz ettir</a>
  <button class="mini-btn" data-copyprompt="${esc(prompt)}">Analiz metnini kopyala</button></div>
  <p class="note">Bu bir telaffuz puanı ya da ses ölçümü değildir: tarayıcının konuşma tanıması ne duyduğunu yazar, uygulama bunu beklenen cümleyle karşılaştırır. Tanıma bazen doğru söyleneni de yanlış yazabilir. Gramer listesi Türkçe konuşanların sık yaptığı hataları arar.</p></div>`;
  out.innerHTML = html;
  out.querySelector("[data-copyprompt]").onclick = async e => { try { await navigator.clipboard.writeText(e.currentTarget.dataset.copyprompt); toast("Kopyalandı; Claude'a yapıştırabilirsin."); } catch (er) { toast("Kopyalanamadı."); } };
  // İstatistik
  const st = state(); st.speak = st.speak || { n: 0, sum: 0, scored: 0, issues: 0 };
  st.speak.n++; st.speak.issues += issues.length;
  save(); markActive();
  out.dispatchEvent(new CustomEvent("sc-result", { bubbles: true, detail: { exact, said, issues } }));
}

