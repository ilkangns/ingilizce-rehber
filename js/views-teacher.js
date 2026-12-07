// Sesli öğretmen ekranı: senaryo seçimi (#ogretmen) ve konuşma (#ogretmen-<senaryo>)
import { SCRIPTS } from "./teacher/scripts.js";
import { createSession, opening, respond, summary, lessonScript, levelOf, LEVEL_NAME } from "./teacher/engine.js";
import * as stt from "./services/stt.js";
import * as tts from "./services/tts.js";
import { aiEndpoint, aiCustom, setAiEndpoint, aiHealth, aiReply } from "./teacher/ai.js";
import PATTERNS from "./data/patterns.js";
import { lesson, VOCAB } from "./data/lessons.js";
import { esc, sayBtns, ICON, toast, fmtDate } from "./ui.js";
import { state, save, programDay, today } from "./store.js";

const doneCount = () => Object.keys(state().done).length;
const level = () => levelOf(doneCount());
const MIC = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3" fill="currentColor"/><path d="M5 11a7 7 0 0014 0M12 18v3" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round"/></svg>';
const STOPI = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="7" y="7" width="10" height="10" rx="2" fill="currentColor"/></svg>';

const FREE = { id: "serbest", t: "Serbest sohbet", d: "İstediğin konuda konuş: günlük hayat, iş, hobiler, planlar", role: "Sohbet arkadaşın", pat: ["halhatir", "ilgi", "sohbet"], aiOnly: true };
function scriptFor(id) {
  if (id === "serbest") return { ...FREE, turns: SCRIPTS.find(s => s.id === "gunluk").turns };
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
 <div class="panel tai" id="tAi">
  <div class="ph"><h3>Yapay zekâ öğretmen</h3><span class="pill" id="tAiState">${aiEndpoint() ? "Kontrol ediliyor…" : "Bağlı değil"}</span></div>
  <p id="tAiText">${aiEndpoint() ? "Bağlantı kontrol ediliyor…" : "Şu an kural tabanlı öğretmen çalışıyor. Yapay zekâ ile serbest konuşmak için bir kez bağlantı (Cloudflare Worker) kurulması gerekiyor."}</p>
  <details class="plain" id="tAiSet" ${aiEndpoint() ? "" : "open"}><summary>Bağlantı ayarı</summary>
   <form class="tch-type" id="tAiForm" autocomplete="off"><input name="u" type="url" inputmode="url" placeholder="https://ogretmen.KULLANICIADI.workers.dev" value="${esc(aiEndpoint())}" aria-label="Worker adresi"><button class="btn small" type="submit">Kaydet ve test et</button></form>
   <p class="note">Buraya yalnızca Worker adresi girilir; bu gizli bilgi değildir. API anahtarı hiçbir zaman bu siteye girilmez, yalnızca Cloudflare'de saklanır. ${aiCustom() ? `<button class="linkbtn" id="tAiDel" type="button">Bu cihazdaki adresi kaldır</button>` : ""}<br>Kurulum: <a href="https://github.com/ilkangns/ingilizce-rehber/blob/main/worker/KURULUM.md" target="_blank" rel="noopener">adım adım rehber</a></p>
  </details>
 </div>
 <div class="tscen">
  <a class="tcard feat" href="#ogretmen-ders"><span class="tc-k">Programdan</span><b>Bugünün dersi · Gün ${d}</b><small>${esc(L.t)}. Günün kelimeleriyle cümle kur, ifadeleri tekrar et.</small></a>
  <a class="tcard ai" href="#ogretmen-serbest"><span class="tc-k">Yapay zekâ gerekir</span><b>Serbest sohbet</b><small>Senaryo yok: istediğin konuda konuş, öğretmen seni anlayıp cevap versin.</small></a>
  ${SCRIPTS.map(s => `<a class="tcard" href="#ogretmen-${s.id}"><span class="tc-k">${esc(s.role)}</span><b>${esc(s.t)}</b><small>${esc(s.d)}</small></a>`).join("")}
 </div>
 ${hist.length ? `<h2 class="mt">Son pratiklerin</h2><ul class="thist">${hist.map(h => { const s = h.ref === "ders" ? { t: "Bugünün dersi" } : h.ref === "serbest" ? FREE : SCRIPTS.find(x => x.id === h.ref) || { t: h.ref }; return `<li><b>${esc(s.t)}</b><span>${h.at ? fmtDate(h.at.slice(0, 10)) : ""} · ${h.mode === "ai" ? `yapay zekâ · ${h.answered || 0} cevap` : `${h.answered || 0}/${h.turns || 0} soru`} · ${h.corrections ? `${h.corrections} düzeltme` : "düzeltme yok"}</span></li>`; }).join("")}</ul>` : ""}
 <div class="panel mt"><h3>Bu öğretmen nasıl çalışır?</h3>
  <ul class="tinfo">
   <li><b>İki çalışma şekli var.</b> <i>Yapay zekâ öğretmen</i> (bağlantı kuruluysa): söylediğini gerçekten anlar, İngilizce cevap verir, sorular sorar, hatalarını doğal biçimde düzeltir; Anthropic'in Claude modelini kullanır. <i>Kural tabanlı öğretmen</i> (bağlantı yoksa ya da hata olursa): senaryodaki soruları sırayla sorar, cevabındaki anahtar kelimeleri ve sık gramer hatalarını tanır; her cümleni anlayamaz.</li>
   <li><b>Yapay zekâya ne gider?</b> Yalnızca tarayıcının yazıya çevirdiği konuşma metni, senaryo, seviyen ve öğrendiğin birkaç kelime. Ses kaydı gönderilmez. Metin, Worker üzerinden Anthropic'e iletilir.</li>
   <li><b>Seviyene göre konuşur.</b> Tamamladığın ders sayısına göre: başlangıçta Türkçe çeviri hep görünür; ileride yalnız istersen açılır.</li>
   <li><b>Programına bağlıdır.</b> "Bugünün dersi" günün kelimelerini ve ifadelerini kullanır; diğer senaryolar Kalıplar sekmesinden kalıp çalıştırır. Derslerde öğrendiğin bir kelimeyi kullanırsan fark eder.</li>
   <li><b>Telaffuz puanı yok.</b> Yapay zekâ sesi duymaz, yalnızca metni görür; bu yüzden telaffuz yorumu yapmaz. Kural tabanlı öğretmen "Benden sonra tekrar et" adımında tarayıcının duyduğunu beklenen cümleyle karşılaştırır ve farklı duyulan kelimeler için somut ipucu verir. Bu bir ses ölçümü değildir; tanıma bazen doğru söyleneni de yanlış yazabilir.</li>
   <li><b>Mikrofon ve gizlilik.</b> Ses kaydın saklanmaz. Konuşman yazıya çevrilmek için tarayıcının konuşma tanıma hizmetine gider (Chrome'da Google, Edge'de Microsoft, Safari'de Apple). Öğretmenin sesi cihazında üretilir.</li>
  </ul>
 </div>
</div></section>`, mount(root) {
    mountAi(root);
    permNote(root);
  }};
}
async function aiStatus(root) {
  const st = root.querySelector("#tAiState"), tx = root.querySelector("#tAiText"); if (!st) return;
  if (!aiEndpoint()) { st.textContent = "Bağlı değil"; st.className = "pill"; tx.textContent = "Şu an kural tabanlı öğretmen çalışıyor. Yapay zekâ ile serbest konuşmak için bir kez bağlantı (Cloudflare Worker) kurulması gerekiyor."; return; }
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
  <p class="tmode"><span class="pill" id="tMode">${aiEndpoint() ? "Yapay zekâ öğretmen (başlayınca bağlanır)" : script.aiOnly ? "Yapay zekâ bağlantısı yok" : "Kural tabanlı öğretmen"}</span>${aiEndpoint() ? "" : ` <a href="#ogretmen">Yapay zekâ bağlantısı</a>`}</p>
  ${script.aiOnly && !aiEndpoint() ? `<p class="tnote warn">Serbest sohbet yapay zekâ bağlantısı gerektirir. Bağlantı kurulana kadar bu sayfada kural tabanlı "Günlük sohbet" soruları sorulur.</p>` : ""}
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
    let sess = null, last = null, startedAt = 0, listening = null, saved = false, alive = true;
    // Yapay zekâ modu: konuşma geçmişi Worker'a gönderilir; hata olursa kural tabanlı moda geçilebilir
    let mode = "rule", ai = null, pending = null;
    const aiCtx = () => {
      const d = programDay(), today = VOCAB.filter(w => w.d === d).map(w => w.en);
      return { words: [...new Set([...(script.id === "ders" ? today : []), ...ctx.knownWords])].slice(0, 30), phrases: ctx.patterns.slice(0, 10).map(p => p[0]), lesson: script.id === "ders" ? lesson(d).t : "" };
    };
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
      setState("speaking", "Öğretmen konuşuyor…");
      await tts.say(r.en, { slow: !!r.slow });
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
      if (r.done) finish(); else setState("idle", idleMsg());
    }
    function startListening() {
      if (listening) { listening.stop(); return; }
      tts.stop(); showErr("");
      setState("listening", "Mikrofon açılıyor… Tarayıcı izin isterse \"İzin ver\"i seç.");
      listening = stt.listen({
        onStart: () => setState("listening", "Dinliyorum… Konuşman bitince kendiliğinden durur."),
        onInterim: t => { live.hidden = false; live.textContent = t; },
        onResult: ({ text, alts }) => { listening = null; handle(text, alts); },
        onError: e => { listening = null; live.hidden = true; showErr(e.message); setState("error", e.kind === "permission" ? "Mikrofon izni yok. Cevabını yazabilirsin." : "Seni duyamadım. Tekrar dene ya da yaz."); },
        onEnd: () => { listening = null; if (tch.dataset.st === "listening") setState("idle", idleMsg()); }
      });
    }
    const sumOf = () => mode === "ai" ? { turns: ai.answered, answered: ai.answered, corrections: ai.corrections, pron: [], usedWords: [], finished: ai.done } : summary(sess);
    function persist() {
      if (saved || !sess || !sumOf().answered) return; saved = true;
      const S = state(), sm = sumOf(), at = new Date().toISOString();
      const nextId = arr => arr.reduce((m, x) => Math.max(m, Number.isInteger(x.id) ? x.id : 0), 0) + 1;
      S.history.push({ id: nextId(S.history), type: "teacher", mode, ref: script.id, at, durationSec: Math.round((Date.now() - startedAt) / 1000), turns: sm.turns, answered: sm.answered, corrections: sm.corrections.length, pron: sm.pron.length, finished: sm.finished });
      sm.corrections.forEach(c => S.mistakes.push({ id: nextId(S.mistakes), ruleId: c.why.slice(0, 80), text: String(c.said).slice(0, 300), found: c.found, corrected: c.fix, src: "teacher", at }));
      if (S.mistakes.length > 300) S.mistakes.splice(0, S.mistakes.length - 300);
      save();
    }
    function finish() {
      if (!sess) return;
      listening && listening.abort(); listening = null; stt.stopListening(); tts.stop();
      persist();
      const sm = sumOf(), mins = Math.max(1, Math.round((Date.now() - startedAt) / 60000));
      $("#tAct").hidden = true; $("#tStart").hidden = true; root.querySelector(".tpriv")?.remove();
      const box = $("#tSum"); box.hidden = false;
      box.innerHTML = `<div class="panel tsum"><h2>Pratik özeti</h2>
       <p>${mode === "ai" ? `Yapay zekâ öğretmenle ${sm.answered} kez konuştun` : `${sm.answered}/${sm.turns} soruyu cevapladın`} · yaklaşık ${mins} dakika${sm.finished || mode === "ai" ? "" : " · konuşmayı erken bitirdin"}.</p>
       ${sm.corrections.length ? `<h3>Düzeltmeler</h3><ul>${sm.corrections.map(c => `<li><span class="found">“${esc(c.said)}”</span> ${esc(c.why)} <span class="fix">${esc(c.fix)}</span></li>`).join("")}</ul>` : `<p class="sc-ok">${mode === "ai" ? "Öğretmen bu konuşmada düzeltme gerektiren bir hata işaretlemedi." : "Bu konuşmada sık yapılan gramer hatalarından hiçbirini bulmadım."}</p>`}
       ${sm.pron.length ? `<h3>Telaffuzda dikkat edeceklerin</h3><ul>${sm.pron.map(p => `<li>${esc(p.tip)}</li>`).join("")}</ul>` : ""}
       ${sm.usedWords.length ? `<p>Derslerden kullandığın kelimeler: <b>${sm.usedWords.map(esc).join(", ")}</b></p>` : ""}
       <p class="note">Bu pratik ilerleme kaydına eklendi. Düzeltmeler bu cihazda saklanır.</p>
       <div class="btns"><a class="btn fill" href="#ogretmen-${esc(script.id)}" id="tRestart">Yeniden başla</a><a class="btn" href="#ogretmen">Başka senaryo</a></div></div>`;
      setState("done", "Konuşma bitti.");
      $("#tRestart").onclick = e => { e.preventDefault(); location.hash = "#ogretmen"; setTimeout(() => location.hash = "#ogretmen-" + script.id, 0); };
    }

    $("#tTr").onchange = () => root.querySelectorAll(".tm.t .tr").forEach(p => p.classList.toggle("hid", !trOn()));
    function startRule(note) {
      setMode("rule", "Kural tabanlı öğretmen");
      sess = createSession(script.aiOnly ? SCRIPTS.find(s => s.id === "gunluk") : script, ctx);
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
      tBubble(r);
      await speakReply(r);
      if (alive && !sess.done) setState("idle", idleMsg());
      $("#tMic")?.focus();
    };
    $("#tRetry").onclick = () => { if (!pending) return; const p = pending; pending = null; handle(p.text, p.alts, p.label); };
    $("#tToRule").onclick = async () => { pending = null; showErr(""); const r = startRule(); tBubble(r); await speakReply(r); if (alive) setState("idle", idleMsg()); };
    $("#tMic") && ($("#tMic").onclick = startListening);
    $("#tHelp").onclick = () => handle("I don't understand", [], "Anlamadım");
    $("#tAgain").onclick = () => last && speakReply(last).then(() => alive && tch.dataset.st === "speaking" && setState("idle", idleMsg()));
    $("#tSlow").onclick = () => last && (setState("speaking", "Öğretmen yavaş konuşuyor…"), tts.say(last.en, { slow: true }).then(() => alive && setState("idle", idleMsg())));
    $("#tEnd").onclick = finish;
    $("#tType").onsubmit = e => { e.preventDefault(); const v = e.target.elements.a.value.trim(); if (!v) return; e.target.elements.a.value = ""; listening && listening.abort(); handle(v); };
    // Sayfadan çıkınca: mikrofonu ve sesi kapat, yarım kalan pratiği kaydet
    return () => { alive = false; listening && listening.abort(); stt.stopListening(); tts.stop(); persist(); };
  }};
}
