// Sesli öğretmen ekranı: senaryo seçimi (#ogretmen) ve konuşma (#ogretmen-<senaryo>)
import { SCRIPTS, FREE_SCRIPT } from "./teacher/scripts.js";
import { createSession, opening, respond, summary, lessonScript, levelOf, LEVEL_NAME, speechStats } from "./teacher/engine.js";
import { mistakesScript, wordsScript, pickWords, pickMistakes } from "./teacher/personal.js";
import * as srs from "./srs.js";
import * as stt from "./services/stt.js";
import * as tts from "./services/tts.js";
import { aiEndpoint, aiCustom, setAiEndpoint, aiHealth, aiReply } from "./teacher/ai.js";
import PATTERNS from "./data/patterns.js";
import { lesson, VOCAB } from "./data/lessons.js";
import { esc, sayBtns, ICON, toast, fmtDate } from "./ui.js";
import { state, save, flushNow, programDay, today } from "./store.js";

const doneCount = () => Object.keys(state().done).length;
// Öğretmen ses tercihleri (bu cihazda): konuşma hızı ve otomatik dinleme
const PREF_KEY = "ing90.teacher";
const RATE = { slow: 0.8, normal: 1, fast: 1.15 };
function prefs() { try { const p = JSON.parse(localStorage.getItem(PREF_KEY) || "{}"); return { speed: RATE[p.speed] ? p.speed : "normal", auto: !!p.auto }; } catch (e) { return { speed: "normal", auto: false }; } }
function setPrefs(p) { try { localStorage.setItem(PREF_KEY, JSON.stringify({ ...prefs(), ...p })); } catch (e) {} }
const buzz = ms => { try { navigator.vibrate && navigator.vibrate(ms); } catch (e) {} };
const level = () => levelOf(doneCount());
const MIC = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3" fill="currentColor"/><path d="M5 11a7 7 0 0014 0M12 18v3" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round"/></svg>';
const STOPI = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="7" y="7" width="10" height="10" rx="2" fill="currentColor"/></svg>';

const FREE = FREE_SCRIPT;
function scriptFor(id) {
  if (id === "serbest") return FREE_SCRIPT;
  if (id === "hatalar") return mistakesScript(state().mistakes || []);
  if (id === "kelimelerim") { const S = state(); return wordsScript(pickWords({ srs: S.srs, done: S.done, vocab: VOCAB, today: today(), day: programDay() })); }
  if (id === "ders") { const d = programDay(); return lessonScript(d, lesson(d), VOCAB.filter(w => w.d === d)); }
  return SCRIPTS.find(s => s.id === id) || null;
}
function contextFor(script) {
  const cats = PATTERNS.filter(c => (script.pat || []).includes(c.id));
  const patterns = cats.flatMap(c => c.items.filter(i => i[4] !== "k").map(i => [i[0], i[1], i[2]]));
  const S = state(), d = programDay();
  const known = new Set();
  Object.values(S.srs).forEach(v => { const w = String(v.en || "").toLowerCase().trim(); if (/^[a-z']{4,}$/.test(w)) known.add(w); });
  VOCAB.filter(w => w.d <= d && S.done[w.d]).forEach(w => { const x = w.en.toLowerCase(); if (/^[a-z']{4,}$/.test(x)) known.add(x); });
  return { level: level(), patterns, knownWords: [...known].slice(0, 400), seed: d, cats };
}
const teacherHistory = () => (state().history || []).filter(h => h.type === "teacher").slice(-4).reverse();

function supportNotes() {
  const n = [];
  if (!stt.sttSupported()) n.push(["warn", "Bu tarayıcı konuşma tanımayı desteklemiyor (örneğin Firefox). Cevaplarını yazarak verebilirsin; öğretmen yine sesli konuşur. Mikrofonla konuşmak için Chrome, Edge ya da Safari kullan."]);
  if (!tts.ttsSupported()) n.push(["warn", "Bu tarayıcıda sesli yanıt yok. Öğretmenin cevapları yalnızca yazılı görünür."]);
  return n;
}
const noteBox = ([k, m]) => `<p class="tnote ${k}">${esc(m)}</p>`;

/* ---------------- Senaryo seçimi ---------------- */
export function teacherHome() {
  const lv = level(), d = programDay(), L = lesson(d), hist = teacherHistory();
  return { title: "Sesli öğretmen", html: `
<section class="band"><div class="wrap">
 <div class="head-row"><div><h1>Sesli öğretmen</h1><p class="lead">Bir senaryo seç, öğretmen sana İngilizce sorular sorsun. Mikrofona konuşarak ya da yazarak cevap ver; anlamazsan önce daha basit İngilizce, sonra Türkçe açıklama gelir.</p></div>
  <p class="pill">Seviyen: ${LEVEL_NAME[lv]} · ${doneCount()} ders</p></div>
 ${supportNotes().map(noteBox).join("")}
 <p class="tnote info" id="tPerm" hidden></p>
 <div class="tscen">
  <a class="tcard feat" href="#ogretmen-ders"><span class="tc-k">Programdan</span><b>Bugünün dersi · Gün ${d}</b><small>${esc(L.t)}. Günün kelimeleriyle cümle kur, ifadeleri tekrar et.</small></a>
  ${(() => { const nm = pickMistakes(state().mistakes || []).length, open = (state().mistakes || []).filter(m => !m.fixed).length; return `<a class="tcard pers" href="#ogretmen-hatalar"><span class="tc-k">Sana özel</span><b>Hatalarımı çalış</b><small>${nm ? `Önceki konuşmalarda düzeltilen ${nm} farklı hatayı doğru söyle${open ? ` · ${open} hata henüz çalışılmadı` : ""}.` : "Henüz kayıtlı hatan yok. Öğretmenle konuştukça düzeltilen cümlelerin burada toplanır."}</small></a>`; })()}
  <a class="tcard pers" href="#ogretmen-kelimelerim"><span class="tc-k">Sana özel</span><b>Kelimelerimle konuş</b><small>Tekrar listendeki ve bitirdiğin derslerdeki kelimelerle sana özel sorular. Kullandığın kelimeler tekrar listende ilerler.</small></a>
  <a class="tcard" href="#ogretmen-serbest"><span class="tc-k">Sohbet arkadaşın</span><b>Serbest sohbet</b><small>10 konu: iş, yemek, hobiler, seyahat, aile, filmler, spor, teknoloji, şehrin, planların. "Let's talk about…" ile değiştir, "you choose" de, öğretmen seçsin.</small></a>
  ${SCRIPTS.map(s => `<a class="tcard" href="#ogretmen-${s.id}"><span class="tc-k">${esc(s.role)}</span><b>${esc(s.t)}</b><small>${esc(s.d)}</small></a>`).join("")}
 </div>
 ${hist.length ? `<h2 class="mt">Son pratiklerin</h2><ul class="thist">${hist.map(h => { const s = h.ref === "ders" ? { t: "Bugünün dersi" } : h.ref === "serbest" ? FREE : h.ref === "hatalar" ? { t: "Hatalarımı çalış" } : h.ref === "kelimelerim" ? { t: "Kelimelerimle konuş" } : SCRIPTS.find(x => x.id === h.ref) || { t: h.ref }; return `<li><b>${esc(s.t)}</b><span>${h.at ? fmtDate(h.at.slice(0, 10)) : ""} · ${h.mode === "ai" ? `yapay zekâ · ${h.answered || 0} cevap` : `${h.answered || 0}/${h.turns || 0} soru`} · ${h.corrections ? `${h.corrections} düzeltme` : "düzeltme yok"}</span></li>`; }).join("")}</ul>` : ""}
 <div class="panel mt"><h3>Bu öğretmen nasıl çalışır?</h3>
  <ul class="tinfo">
   <li><b>Yapay zekâ değildir, kural tabanlıdır; internet ve API gerektirmez.</b> Senaryonun sorularını sorar; cevabındaki isim, şehir, meslek, yemek, gün ve saat gibi bilgileri yakalar ve kullanır. Bahsettiğin konuya (futbol, müzik, aile, iş…) göre ek soru sorar, söylediğini kendi cümlesiyle tekrarlar, "And you?" diye sorarsan kendi cevabını verir. Sık gramer hatalarını konuşmayı kesmeden düzeltir. Her cümleni gerçekten anlayamaz; beklenmedik bir cevapta örnek vererek devam eder.</li>
   <li><b>Seviyene göre konuşur.</b> Tamamladığın ders sayısına göre: başlangıçta Türkçe çeviri hep görünür; ileride yalnız istersen açılır.</li>
   <li><b>Programına bağlıdır.</b> "Bugünün dersi" günün kelimelerini ve ifadelerini kullanır; diğer senaryolar Kalıplar sekmesinden kalıp çalıştırır. Derslerde öğrendiğin bir kelimeyi kullanırsan fark eder.</li>
   <li><b>Telaffuz puanı yok.</b> "Benden sonra tekrar et" adımında tarayıcının duyduğunu beklenen cümleyle karşılaştırır ve farklı duyulan kelimeler için somut ipucu verir. Bu bir ses ölçümü değildir; tanıma bazen doğru söyleneni de yanlış yazabilir.</li>
   <li><b>Mikrofon ve gizlilik.</b> Ses kaydın saklanmaz. Konuşman yazıya çevrilmek için tarayıcının konuşma tanıma hizmetine gider (Chrome'da Google, Edge'de Microsoft, Safari'de Apple). Öğretmenin sesi cihazında üretilir.</li>
  </ul>
 </div>
 <div class="panel tai mt" id="tAi">
  <div class="ph"><h3>İsteğe bağlı: yapay zekâ bağlantısı</h3><span class="pill" id="tAiState">${aiEndpoint() ? "Kontrol ediliyor…" : "Bağlı değil"}</span></div>
  <p id="tAiText">${aiEndpoint() ? "Bağlantı kontrol ediliyor…" : "Öğretmen şu an yapay zekâsız (kural tabanlı) çalışıyor; bunun için hiçbir kurulum gerekmez. İleride istersen bir Anthropic API anahtarı ve Cloudflare Worker ile yapay zekâ öğretmen eklenebilir."}</p>
  <details class="plain" id="tAiSet"><summary>Bağlantı ayarı</summary>
   <form class="tch-type" id="tAiForm" autocomplete="off"><input name="u" type="url" inputmode="url" placeholder="https://ogretmen.KULLANICIADI.workers.dev" value="${esc(aiEndpoint())}" aria-label="Worker adresi"><button class="btn small" type="submit">Kaydet ve test et</button></form>
   <p class="note">Buraya yalnızca Worker adresi girilir; bu gizli bilgi değildir. API anahtarı hiçbir zaman bu siteye girilmez, yalnızca Cloudflare'de saklanır. ${aiCustom() ? `<button class="linkbtn" id="tAiDel" type="button">Bu cihazdaki adresi kaldır</button>` : ""}<br>Kurulum: <a href="https://github.com/ilkangns/ingilizce-rehber/blob/main/worker/KURULUM.md" target="_blank" rel="noopener">adım adım rehber</a></p>
  </details>
 </div>
</div></section>`, mount(root) {
    mountAi(root);
    permNote(root);
  }};
}
async function aiStatus(root) {
  const st = root.querySelector("#tAiState"), tx = root.querySelector("#tAiText"); if (!st) return;
  if (!aiEndpoint()) { st.textContent = "Bağlı değil"; st.className = "pill"; tx.textContent = "Öğretmen şu an yapay zekâsız (kural tabanlı) çalışıyor; bunun için hiçbir kurulum gerekmez. İleride istersen bir Anthropic API anahtarı ve Cloudflare Worker ile yapay zekâ öğretmen eklenebilir."; return; }
  st.textContent = "Kontrol ediliyor…"; st.className = "pill";
  try {
    const h = await aiHealth(); if (!st.isConnected) return;
    if (h && h.ok && h.ai) { st.textContent = "Bağlı"; st.className = "pill ok"; tx.textContent = `Yapay zekâ öğretmen hazır (${h.model}). Senaryolarda ve serbest sohbette söylediklerini anlayarak cevap verir.`; }
    else { st.textContent = "Anahtar eksik"; st.className = "pill bad"; tx.textContent = "Worker'a ulaşıldı ama API anahtarı tanımlanmamış. Cloudflare'de ANTHROPIC_API_KEY gizli değişkenini ekle. O zamana kadar kural tabanlı öğretmen çalışır."; }
  } catch (e) { if (!st.isConnected) return; st.textContent = "Ulaşılamıyor"; st.className = "pill bad"; tx.textContent = `${e.message} O zamana kadar kural tabanlı öğretmen çalışır.`; }
}
function mountAi(root) {
  aiStatus(root);
  const f = root.querySelector("#tAiForm");
  f && (f.onsubmit = e => { e.preventDefault(); if (!setAiEndpoint(f.elements.u.value)) { toast("Geçersiz adres. https:// ile başlayan Worker adresini gir."); return; } toast(f.elements.u.value.trim() ? "Adres kaydedildi, test ediliyor." : "Adres kaldırıldı."); aiStatus(root); });
  const d = root.querySelector("#tAiDel");
  d && (d.onclick = () => { setAiEndpoint(""); f.elements.u.value = aiEndpoint(); toast("Bu cihazdaki adres kaldırıldı."); aiStatus(root); });
}
async function permNote(root) {
    const p = await stt.micPermission(), el = root.querySelector("#tPerm"); if (!el || !el.isConnected) return;
    if (p === "denied") { el.hidden = false; el.className = "tnote warn"; el.textContent = "Bu site için mikrofon izni kapalı. Adres çubuğundaki kilit simgesinden mikrofona izin vermezsen yalnızca yazarak cevap verebilirsin."; }
    else if (p === "prompt" && stt.sttSupported()) { el.hidden = false; el.textContent = "İlk kez konuştuğunda tarayıcı mikrofon izni isteyecek. \"İzin ver\"i seç."; }
}

/* ---------------- Konuşma ---------------- */
export function teacherSession(id) {
  const script = scriptFor(id); if (!script) return teacherHome();
  if (script.empty) return { title: `Öğretmen · ${script.t}`, html: `<section class="band"><div class="wrap"><nav class="crumbs"><a href="#ogretmen">Sesli öğretmen</a> › ${esc(script.t)}</nav>
   <div class="state-box"><div><h1 class="state-t">${esc(script.t)}</h1><p>${id === "hatalar" ? "Henüz çalışılacak hatan yok. Öğretmenle bir senaryo konuştuğunda düzeltilen cümlelerin kaydedilir ve burada tekrar çalışılır." : "Henüz kelimen yok. Bir ders bitirdiğinde ya da Kelimeler sekmesinden tekrar listene kelime eklediğinde burada onlarla konuşabilirsin."}</p><div class="btns"><a class="btn fill" href="#ogretmen-tanisma">Tanışma senaryosuyla başla</a><a class="btn" href="#ogretmen">Bütün senaryolar</a></div></div></div></div></section>` };
  const ctx = contextFor(script), lv = ctx.level;
  const useful = ctx.cats.flatMap(c => c.items.filter(i => i[4] !== "k").slice(0, 4));
  return { title: `Öğretmen · ${script.t}`, html: `
<section class="band"><div class="wrap">
 <nav class="crumbs"><a href="#ogretmen">Sesli öğretmen</a> › ${esc(script.t)}</nav>
 <div class="tgrid">
 <div class="tch" id="tch" data-st="idle">
  <div class="tch-top">
   <div class="tch-av" aria-hidden="true"><span class="bars"><i></i><i></i><i></i><i></i><i></i></span></div>
   <div class="tch-h"><h1>${esc(script.t)}</h1><p class="tch-status" id="tStatus" role="status">Başlamak için "Konuşmayı başlat"a dokun.</p></div>
   <label class="chk"><input type="checkbox" id="tTr" ${lv === 1 ? "checked" : ""}> Türkçeyi göster</label>
  </div>
  ${aiEndpoint() ? `<p class="tmode"><span class="pill" id="tMode">Yapay zekâ öğretmen (başlayınca bağlanır)</span></p>` : `<p class="tmode" hidden><span class="pill" id="tMode">Kural tabanlı öğretmen</span></p>`}
  <div class="taud" role="group" aria-label="Ses ayarları">
   <span class="taud-l">Öğretmenin hızı</span>
   <div class="seg" id="tSpeed">${[["slow", "Yavaş"], ["normal", "Normal"], ["fast", "Hızlı"]].map(([k, l]) => `<button type="button" data-speed="${k}" class="${prefs().speed === k ? "on" : ""}">${l}</button>`).join("")}</div>
   ${stt.sttSupported() ? `<label class="chk"><input type="checkbox" id="tAuto" ${prefs().auto ? "checked" : ""}> Öğretmen bitince otomatik dinle</label>` : ""}
  </div>
  ${supportNotes().map(noteBox).join("")}
  ${stt.sttSupported() ? `<p class="note tpriv">Ses kaydın saklanmaz. Konuşman yazıya çevrilmek için tarayıcının konuşma tanıma hizmetine gider.</p>` : ""}
  <div class="tnote warn" id="tErr" hidden><p id="tErrMsg"></p><div class="btns" id="tErrAct" hidden><button class="mini-btn" id="tRetry" type="button">Tekrar dene</button><button class="mini-btn" id="tToRule" type="button">Kural tabanlı öğretmenle devam et</button></div></div>
  <ol class="tch-log" id="tLog"></ol>
  <p class="tch-live" id="tLive" aria-live="polite" hidden></p>
  <div class="tch-ctrl" id="tCtrl">
   <button class="btn fill big" id="tStart">${ICON.play} Konuşmayı başlat</button>
   <div class="tch-act" id="tAct" hidden>
    ${stt.sttSupported() ? `<button class="tch-mic" id="tMic" type="button">${MIC}<span>Konuş</span></button>` : ""}
    <div class="btns">
     <button class="mini-btn" id="tHelp" type="button">Anlamadım</button>
     <button class="mini-btn" id="tAgain" type="button">${ICON.play}<span>Tekrar söyle</span></button>
     <button class="mini-btn" id="tSlow" type="button">${ICON.slow}<span>Yavaş söyle</span></button>
     <button class="mini-btn tend" id="tEnd" type="button">Konuşmayı bitir</button>
    </div>
    <form class="tch-type" id="tType" autocomplete="off"><input name="a" placeholder="${stt.sttSupported() ? "Ya da cevabını yaz…" : "Cevabını İngilizce yaz…"}" aria-label="Cevabını yaz" autocapitalize="off" spellcheck="false"><button class="btn small" type="submit">Gönder</button></form>
   </div>
  </div>
  <div id="tSum" hidden></div>
 </div>
 <aside class="panel tside">
  <h3>Bu konuşmada işine yarar</h3>
  ${script.id === "ders" ? `<p class="note">Günün kelimeleri:</p><ul class="tuse">${VOCAB.filter(w => w.d === programDay()).map(w => `<li><b>${esc(w.en)}</b> · ${esc(w.tr)}<div class="btns">${sayBtns(w.en, { slow: false, pp: false, sc: false })}</div></li>`).join("")}</ul>` :
    `<ul class="tuse">${useful.map(i => `<li><b>${esc(i[0])}</b> · ${esc(i[2])}<div class="btns">${sayBtns(i[0], { slow: false, pp: false, sc: false, fav: i[2] })}</div></li>`).join("")}</ul><p class="note">Hepsi: <a href="#kaliplar-${esc((script.pat || [])[0] || "")}">Kalıplar</a></p>`}
 </aside>
 </div>
</div></section>`, mount(root) {
    const $ = s => root.querySelector(s);
    const log = $("#tLog"), status = $("#tStatus"), live = $("#tLive"), tch = $("#tch"), err = $("#tErr");
    let sess = null, last = null, startedAt = 0, listening = null, saved = false, alive = true, gradedWords = [];
    // Yapay zekâ modu: konuşma geçmişi Worker'a gönderilir; hata olursa kural tabanlı moda geçilebilir
    let mode = "rule", ai = null, pending = null;
    const aiCtx = () => {
      const d = programDay(), today = VOCAB.filter(w => w.d === d).map(w => w.en);
      return { words: [...new Set([...(script.id === "ders" ? today : []), ...ctx.knownWords])].slice(0, 30), phrases: ctx.patterns.slice(0, 10).map(p => p[0]), lesson: script.id === "ders" ? lesson(d).t : "" };
    };
    // Konuşma sırasında ekran kararmasın (destekleyen tarayıcılarda)
    let lock = null;
    const wake = async () => { try { if (!lock && navigator.wakeLock && document.visibilityState === "visible") { lock = await navigator.wakeLock.request("screen"); lock.addEventListener?.("release", () => { lock = null; }); } } catch (e) { lock = null; } };
    const unwake = () => { try { lock && lock.release(); } catch (e) {} lock = null; };
    const setMode = (m, label) => { mode = m; const el = $("#tMode"); if (el) { el.textContent = label; el.className = "pill " + (m === "ai" ? "ok" : ""); } };
    const setState = (st, msg) => { if (!alive) return; tch.dataset.st = st; status.textContent = msg; const m = $("#tMic"); if (m) { m.classList.toggle("on", st === "listening"); m.innerHTML = st === "listening" ? `${STOPI}<span>Dur</span>` : `${MIC}<span>Konuş</span>`; m.disabled = st === "speaking" && false; } };
    const idleMsg = () => stt.sttSupported() ? "Sıra sende: mikrofona dokun ve cevap ver ya da yaz." : "Sıra sende: cevabını aşağıya yaz.";
    const showErr = (m, actions) => { err.hidden = !m; $("#tErrMsg").textContent = m || ""; $("#tErrAct").hidden = !actions; };
    const scrollEnd = () => { const li = log.lastElementChild; li && li.scrollIntoView({ block: "nearest", behavior: "smooth" }); };
    const trOn = () => $("#tTr").checked;

    const tBubble = r => {
      const li = document.createElement("li"); li.className = "tm t";
      li.innerHTML = `<div class="bub"><p class="en">${esc(r.en)}</p>${r.tr ? `<p class="tr ${trOn() || r.showTr ? "" : "hid"}">${esc(r.tr)}</p>` : ""}
       ${r.note ? `<p class="tfix">${esc(r.note)}</p>` : ""}
       ${r.fix ? `<p class="tfix">Küçük düzeltme: “${esc(r.fix.said)}” → <b>“${esc(r.fix.better)}”</b>${r.fix.why_tr ? ` · ${esc(r.fix.why_tr)}` : ""}</p>` : ""}
       ${r.suggest ? `<p class="tsug">Şöyle cevap verebilirsin: <b>${esc(r.suggest)}</b> <button class="mini-btn" data-say="${esc(r.suggest)}" data-slow="1">${ICON.slow}<span>Dinle</span></button></p>` : ""}
       ${r.fb && r.fb.length ? `<div class="tpron"><b>Telaffuz geri bildirimi</b>${r.heard ? `<p class="note">Duyduğum: “${esc(r.heard)}”</p>` : ""}<ul>${r.fb.map(f => `<li>${esc(f.tip)}${f.heard !== undefined && f.word && !f.word.includes(" ") ? ` <button class="mini-btn" data-say="${esc(f.word)}" data-slow="1">${ICON.play}<span>${esc(f.word)}</span></button>` : ""}</li>`).join("")}</ul><p class="note">Bu bir puan ya da ses ölçümü değildir; tarayıcının duyduğu kelimelerle beklenen cümlenin karşılaştırmasıdır.</p></div>` : ""}
       ${r.expect ? `<div class="btns"><button class="mini-btn" data-say="${esc(r.expect)}">${ICON.play}<span>Cümleyi dinle</span></button><button class="mini-btn" data-say="${esc(r.expect)}" data-slow="1">${ICON.slow}<span>Yavaş</span></button></div>` : ""}</div>`;
      log.appendChild(li); scrollEnd();
    };
    const uBubble = (text, label) => { const li = document.createElement("li"); li.className = "tm u"; li.innerHTML = `<div class="bub">${label ? `<i>${esc(label)}</i>` : `<p>${esc(text)}</p>`}</div>`; log.appendChild(li); scrollEnd(); };

    async function speakReply(r) {
      last = r;
      if (!tts.ttsSupported()) return;
      setState("speaking", stt.sttSupported() ? "Öğretmen konuşuyor… Sözünü kesmek için mikrofona dokun." : "Öğretmen konuşuyor…");
      await tts.say(r.en, { slow: !!r.slow, rate: RATE[prefs().speed] });
    }
    // Öğretmen bitince otomatik dinleme (ayar açıksa); iOS gibi izin vermeyen tarayıcılarda dokunmaya döner
    function afterSpeak() {
      if (!alive || !sess || sess.done) return;
      setState("idle", idleMsg());
      if (prefs().auto && stt.sttSupported() && !listening) setTimeout(() => { if (alive && tch.dataset.st === "idle") startListening(true); }, 250);
    }
    // Yapay zekâdan bir sonraki cevap (öğrencinin mesajı ai.msgs'e eklenmiş olmalı)
    async function aiTurn() {
      const j = await aiReply({ scenario: script.id, level: lv, messages: ai.msgs, context: aiCtx() });
      ai.msgs.push({ role: "assistant", content: j.reply });
      if (j.correction) ai.corrections.push({ said: j.correction.said, found: j.correction.said, why: j.correction.why_tr || "Düzeltme", fix: j.correction.better });
      if (j.end) ai.done = true;
      return { en: j.reply, tr: j.tr, note: j.tr_help || null, showTr: !!j.tr_help, fix: j.correction, suggest: j.suggestion, done: j.end };
    }
    async function handle(text, alts = [], label) {
      if (!sess || sess.done) return;
      showErr(""); live.hidden = true;
      uBubble(text, label);
      setState("thinking", mode === "ai" ? "Öğretmen düşünüyor…" : "Cevabın değerlendiriliyor…");
      let r;
      if (mode === "ai") {
        ai.msgs.push({ role: "user", content: text.slice(0, 600) }); ai.answered++;
        try { r = await aiTurn(); }
        catch (e) { ai.msgs.pop(); ai.answered--; pending = { text, alts, label }; if (!alive) return; log.lastElementChild?.remove(); showErr(`Yapay zekâ cevap veremedi: ${e.message}`, true); setState("error", "Yapay zekâ cevap vermedi. Tekrar deneyebilir ya da kural tabanlı öğretmenle devam edebilirsin."); return; }
        if (!alive) return;
      } else r = respond(sess, text, alts);
      tBubble(r);
      await speakReply(r);
      if (!alive) return;
      if (r.done) finish(); else afterSpeak();
    }
    function startListening(auto) {
      if (listening) { listening.stop(); buzz(15); return; }
      tts.stop(); showErr(""); buzz(25); wake();
      setState("listening", "Mikrofon açılıyor… Tarayıcı izin isterse \"İzin ver\"i seç.");
      listening = stt.listen({
        onStart: () => setState("listening", "Dinliyorum… Konuşman bitince kendiliğinden durur."),
        onInterim: t => { live.hidden = false; live.textContent = t; },
        onResult: ({ text, alts }) => { listening = null; handle(text, alts); },
        onError: e => { listening = null; live.hidden = true; if (auto && e.kind === "no-speech") { setState("idle", "Seni duymadım. Hazır olunca mikrofona dokun."); return; } showErr(e.message); setState("error", e.kind === "permission" ? "Mikrofon izni yok. Cevabını yazabilirsin." : "Seni duyamadım. Tekrar dene ya da yaz."); },
        onEnd: () => { listening = null; if (tch.dataset.st === "listening") setState("idle", idleMsg()); }
      });
    }
    const sumOf = () => mode === "ai" ? (() => { const utter = ai.msgs.filter((m, i) => m.role === "user" && i > 0).map(m => ({ text: m.content, tr: /[çğışöü]/i.test(m.content) })); return { turns: ai.answered, answered: ai.answered, corrections: ai.corrections, pron: [], usedWords: [], finished: ai.done, utter, fixResults: [], wordUse: [], topics: [], phrases: [], stats: speechStats(utter) }; })() : summary(sess);
    function persist() {
      if (saved || !sess || !sumOf().answered) return; saved = true;
      const S = state(), sm = sumOf(), at = new Date().toISOString();
      const nextId = arr => arr.reduce((m, x) => Math.max(m, Number.isInteger(x.id) ? x.id : 0), 0) + 1;
      const st = sm.stats || {};
      S.history.push({ id: nextId(S.history), type: "teacher", mode, ref: script.id, at, durationSec: Math.round((Date.now() - startedAt) / 1000), turns: sm.turns, answered: sm.answered, corrections: sm.corrections.length, pron: sm.pron.length, finished: sm.finished, sentences: st.sentences || 0, words: st.words || 0, avg: st.avg || 0, unique: st.unique || 0 });
      // Hatalarımı çalış: doğru söylenen hataları "çalışıldı" olarak işaretle
      (sm.fixResults || []).filter(f => f.ok).forEach(f => { (S.mistakes || []).filter(m => m.ruleId === f.m.ruleId).forEach(m => { m.fixed = true; m.fixedAt = at; }); });
      // Kelimelerimle konuş: doğru kullanılan ve tekrar zamanı gelen kelimeler tekrar listesinde ilerler
      gradedWords = (sm.wordUse || []).filter(u => u.used && S.srs[u.w.id] && S.srs[u.w.id].due <= today()).map(u => { srs.grade(u.w.id, true); return u.w.en; });
      sm.corrections.forEach(c => S.mistakes.push({ id: nextId(S.mistakes), ruleId: c.why.slice(0, 80), text: String(c.said).slice(0, 300), found: c.found, corrected: c.fix, src: "teacher", at }));
      if (S.mistakes.length > 300) S.mistakes.splice(0, S.mistakes.length - 300);
      save();
      // Pratik sonu önemli veri: gecikmeli kaydı beklemeden hemen diske yaz (sayfa hemen kapatılsa da kaybolmasın)
      try { flushNow && flushNow(); } catch (e) {}
    }
    function finish() {
      if (!sess) return;
      listening && listening.abort(); listening = null; stt.stopListening(); tts.stop();
      persist();
      const sm = sumOf(), mins = Math.max(1, Math.round((Date.now() - startedAt) / 60000)), st = sm.stats || {};
      $("#tAct").hidden = true; $("#tStart").hidden = true; root.querySelector(".tpriv")?.remove(); unwake();
      const box = $("#tSum"); box.hidden = false;
      box.innerHTML = reportHtml({ sm, st, mins, mode, script, graded: gradedWords });
      box.querySelectorAll("[data-addk]").forEach(b => b.onclick = () => { const [en, ok] = [b.dataset.addk, b.dataset.ok || ""]; srs.add("T:" + en.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 60), en, "", ok, `Öğretmen · ${script.t}`.slice(0, 120)); b.textContent = "Tekrar listesinde"; b.disabled = true; toast(`"${en}" tekrar listene eklendi.`); });
      box.scrollIntoView({ block: "start", behavior: "smooth" });
      setState("done", "Konuşma bitti.");
      $("#tRestart").onclick = e => { e.preventDefault(); location.hash = "#ogretmen"; setTimeout(() => location.hash = "#ogretmen-" + script.id, 0); };
    }

    $("#tTr").onchange = () => root.querySelectorAll(".tm.t .tr").forEach(p => p.classList.toggle("hid", !trOn()));
    function startRule(note) {
      setMode("rule", "Kural tabanlı öğretmen");
      sess = createSession(script, ctx);
      if (note) showErr(note);
      return opening(sess);
    }
    $("#tStart").onclick = async () => {
      startedAt = Date.now();
      $("#tStart").hidden = true; $("#tAct").hidden = false;
      let r = null;
      if (aiEndpoint()) {
        setState("thinking", "Yapay zekâ öğretmene bağlanılıyor…");
        ai = { msgs: [{ role: "user", content: "[START]" }], corrections: [], answered: 0, done: false };
        sess = ai; mode = "ai";
        try { r = await aiTurn(); setMode("ai", "Yapay zekâ öğretmen (Claude)"); }
        catch (e) { if (!alive) return; r = startRule(`Yapay zekâ öğretmene bağlanılamadı: ${e.message} Kural tabanlı öğretmenle devam ediliyor.`); }
      } else r = startRule();
      if (!alive) return;
      wake();
      tBubble(r);
      await speakReply(r);
      afterSpeak();
      $("#tMic")?.focus();
    };
    $("#tRetry").onclick = () => { if (!pending) return; const p = pending; pending = null; handle(p.text, p.alts, p.label); };
    $("#tToRule").onclick = async () => { pending = null; showErr(""); const r = startRule(); tBubble(r); await speakReply(r); if (alive) setState("idle", idleMsg()); };
    $("#tMic") && ($("#tMic").onclick = () => startListening(false));
    $("#tHelp").onclick = () => handle("I don't understand", [], "Anlamadım");
    $("#tAgain").onclick = () => last && speakReply(last).then(() => alive && tch.dataset.st === "speaking" && setState("idle", idleMsg()));
    $("#tSlow").onclick = () => last && (setState("speaking", "Öğretmen yavaş konuşuyor…"), tts.say(last.en, { slow: true, rate: RATE[prefs().speed] }).then(() => alive && setState("idle", idleMsg())));
    $("#tEnd").onclick = finish;
    $("#tType").onsubmit = e => { e.preventDefault(); const v = e.target.elements.a.value.trim(); if (!v) return; e.target.elements.a.value = ""; listening && listening.abort(); handle(v); };
    // Hız ve otomatik dinleme ayarı
    root.querySelectorAll("[data-speed]").forEach(b => b.onclick = () => { setPrefs({ speed: b.dataset.speed }); root.querySelectorAll("[data-speed]").forEach(x => x.classList.toggle("on", x === b)); if (last) speakReply(last).then(afterSpeak); });
    $("#tAuto") && ($("#tAuto").onchange = e => setPrefs({ auto: e.target.checked }));
    // Sayfadan çıkınca: mikrofonu ve sesi kapat, ekran kilidini bırak, yarım kalan pratiği kaydet
    return () => { alive = false; listening && listening.abort(); stt.stopListening(); tts.stop(); unwake(); persist(); };
  }};
}

/* ---------------- Konuşma sonu öğrenme raporu ---------------- */
function reportHtml({ sm, st, mins, mode, script, graded }) {
  const good = [], next = [];
  if (st.sentences >= 2 && st.full >= Math.ceil(st.sentences / 2)) good.push(`Cevaplarının çoğu tam cümleydi (${st.full}/${st.sentences} cümle en az 4 kelime).`);
  if (st.past) good.push(`Geçmiş zaman kullandın (${st.past} cümlede).`);
  if (st.questions) good.push(`Öğretmene ${st.questions} kez soru sordun; sohbeti karşılıklı yürüttün.`);
  if (st.sentences >= 3 && !sm.corrections.length) good.push(mode === "ai" ? "Öğretmen düzeltme gerektiren bir hata işaretlemedi." : "Sık yapılan gramer hatalarından hiçbirini yapmadın.");
  if (st.sentences >= 3 && !st.turkish) good.push("Bütün cevaplarını İngilizce verdin.");
  if (sm.usedWords.length) good.push(`Derslerden kelime kullandın: ${sm.usedWords.join(", ")}.`);
  const fixedN = (sm.fixResults || []).filter(f => f.ok).length;
  if (fixedN) good.push(`${fixedN} eski hatanı bu sefer doğru söyledin.`);
  const silent = !sm.answered && !(st.sentences || 0);
  if (!good.length && !silent) good.push("Kısa da olsa konuştun. Her pratik bir adım; bir dahaki sefere biraz daha uzun cevap vermeyi dene.");
  if (st.sentences >= 2 && st.avg < 4) next.push(`Cevapların ortalama ${st.avg} kelime. Bir bilgi ekleyerek uzat: "…, because …" ya da "… and …".`);
  if (sm.corrections.length) next.push(`Bu konuşmada ${sm.corrections.length} düzeltme var. "Hatalarımı çalış" ile bunları tekrar söyle.`);
  if (sm.pron.length) next.push("Telaffuz notlarındaki kelimeleri önce yavaş dinle, sonra tek tek tekrar et.");
  if (st.sentences >= 3 && !st.past) next.push('Geçmiş zamanı dene: "Yesterday I …", "Last weekend I …".');
  if (st.turkish) next.push("Bazı cevapların Türkçeydi. Kısa da olsa İngilizce söylemeyi dene; anlamazsan \"Anlamadım\" düğmesi var.");
  if (silent) next.push("Bir dahaki sefere mikrofona dokunup ya da yazarak en az birkaç soruya cevap ver; rapor senin cevaplarına göre hazırlanır.");
  if (!next.length) next.push("Farklı bir senaryo dene ya da aynı senaryoda daha uzun cevaplar ver.");
  // Kurallara göre gruplanmış düzeltmeler
  const groups = new Map(); sm.corrections.forEach(c => { const g = groups.get(c.why) || { why: c.why, fix: c.fix, items: [] }; g.items.push(c.said); groups.set(c.why, g); });
  const prev = (state().history || []).filter(h => h.type === "teacher" && h.ref === script.id && h.sentences).slice(-2, -1)[0];
  const tile = (v, l) => `<div class="rt"><b>${v}</b><span>${l}</span></div>`;
  return `<div class="panel tsum" tabindex="-1"><h2>Öğrenme raporu</h2>
   <p class="note">${esc(script.t)} · ${mode === "ai" ? "yapay zekâ öğretmen" : "kural tabanlı öğretmen"} · ${fmtDate(today())}${sm.finished ? "" : " · konuşmayı erken bitirdin"}</p>
   <div class="rstats">${tile(`${mins} dk`, "Süre")}${tile(st.sentences || 0, "İngilizce cevap")}${tile(st.words || 0, "Kelime")}${tile(st.avg || 0, "Ortalama cümle uzunluğu")}${tile(st.unique || 0, "Farklı kelime")}${tile(sm.corrections.length, "Düzeltme")}</div>
   ${prev ? `<p class="note">Önceki ${esc(script.t)} pratiğinde ortalama cümle uzunluğun ${prev.avg}, bugün ${st.avg || 0} kelime${(st.avg || 0) > prev.avg ? ". Gelişme var!" : "."}</p>` : ""}
   ${st.longest && st.longest.split(" ").length >= 5 ? `<p>En uzun cümlen: <i>“${esc(st.longest)}”</i></p>` : ""}
   ${silent ? `<p class="tnote warn">Bu konuşmada hiç cevap vermeden bitirdin; değerlendirilecek bir şey yok ve konuşma ilerleme kaydına eklenmedi.</p>` : `<h3>İyi gidenler</h3><ul class="rgood">${good.map(x => `<li>${esc(x)}</li>`).join("")}</ul>`}
   ${groups.size ? `<h3>Düzeltmeler</h3><ul>${[...groups.values()].map(g => `<li><b>${esc(g.why)}</b>${g.items.length > 1 ? ` <span class="pill">${g.items.length} kez</span>` : ""}<br>${g.items.map(x => `<span class="found">“${esc(x)}”</span>`).join(" · ")}<span class="fix">${esc(g.fix)}</span></li>`).join("")}</ul>` : ""}
   ${sm.pron.length ? `<h3>Telaffuz notları</h3><ul>${sm.pron.map(p => `<li>${esc(p.tip)}${p.word && !p.word.includes(" ") ? ` <button class="mini-btn" data-say="${esc(p.word)}" data-slow="1">${ICON.slow}<span>${esc(p.word)}</span></button>` : ""}</li>`).join("")}</ul><p class="note">Telaffuz notları puan değildir; tarayıcının duyduğu kelimelerle beklenen cümlenin karşılaştırmasıdır.</p>` : ""}
   ${(sm.fixResults || []).length ? `<h3>Hata çalışması</h3><ul>${sm.fixResults.map(f => `<li>${f.ok ? "✓" : "○"} <span class="found">“${esc(f.m.text)}”</span> → ${f.ok ? `<span class="fix">“${esc(f.said)}” (doğru)</span>` : `<span>henüz değil, tekrar çalış</span>`}</li>`).join("")}</ul>` : ""}
   ${(script.words || []).length && (sm.wordUse || []).length + (sm.utter || []).length ? `<h3>Kelimeler</h3><ul>${script.words.map(w => { const used = (sm.wordUse || []).some(u => u.used && u.w.id === w.id); return `<li>${used ? "✓" : "○"} <b>${esc(w.en)}</b> · ${esc(w.tr)}${used ? "" : " (bu konuşmada kullanılmadı)"}</li>`; }).join("")}</ul>${graded.length ? `<p class="sc-ok">Tekrar zamanı gelen ${graded.length} kelime (${esc(graded.join(", "))}) doğru kullandığın için tekrar listende bir basamak ilerledi.</p>` : ""}` : ""}
   ${(sm.phrases || []).length ? `<h3>Çalıştığın kalıplar</h3><ul>${sm.phrases.map(p => `<li>${esc(p.en)} <button class="mini-btn" data-addk="${esc(p.en)}" data-ok="${esc(p.ok || "")}">+ Tekrar</button></li>`).join("")}</ul>` : ""}
   <h3>Sıradaki adım</h3><ul>${next.map(x => `<li>${esc(x)}</li>`).join("")}</ul>
   ${silent ? "" : `<p class="note">Bu pratik ilerleme kaydına eklendi; düzeltmeler bu cihazda saklanır.</p>`}
   <div class="btns">${sm.corrections.length || (state().mistakes || []).some(m => !m.fixed) ? `<a class="btn fill" href="#ogretmen-hatalar">Hatalarımı çalış</a>` : ""}<a class="btn ${sm.corrections.length ? "" : "fill"}" href="#ogretmen-${esc(script.id)}" id="tRestart">Yeniden başla</a><a class="btn" href="#ogretmen-kelimelerim">Kelimelerimle konuş</a><a class="btn" href="#ogretmen">Başka senaryo</a></div></div>`;
}
