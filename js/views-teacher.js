// Sesli öğretmen ekranı: senaryo seçimi (#ogretmen) ve konuşma (#ogretmen-<senaryo>)
import { SCRIPTS } from "./teacher/scripts.js";
import { createSession, opening, respond, summary, lessonScript, levelOf, LEVEL_NAME } from "./teacher/engine.js";
import * as stt from "./services/stt.js";
import * as tts from "./services/tts.js";
import PATTERNS from "./data/patterns.js";
import { lesson, VOCAB } from "./data/lessons.js";
import { esc, sayBtns, ICON, toast, fmtDate } from "./ui.js";
import { state, save, programDay, today } from "./store.js";

const doneCount = () => Object.keys(state().done).length;
const level = () => levelOf(doneCount());
const MIC = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3" fill="currentColor"/><path d="M5 11a7 7 0 0014 0M12 18v3" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round"/></svg>';
const STOPI = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="7" y="7" width="10" height="10" rx="2" fill="currentColor"/></svg>';

function scriptFor(id) {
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
  ${SCRIPTS.map(s => `<a class="tcard" href="#ogretmen-${s.id}"><span class="tc-k">${esc(s.role)}</span><b>${esc(s.t)}</b><small>${esc(s.d)}</small></a>`).join("")}
 </div>
 ${hist.length ? `<h2 class="mt">Son pratiklerin</h2><ul class="thist">${hist.map(h => { const s = h.ref === "ders" ? { t: "Bugünün dersi" } : SCRIPTS.find(x => x.id === h.ref) || { t: h.ref }; return `<li><b>${esc(s.t)}</b><span>${h.at ? fmtDate(h.at.slice(0, 10)) : ""} · ${h.answered || 0}/${h.turns || 0} soru · ${h.corrections ? `${h.corrections} düzeltme` : "düzeltme yok"}</span></li>`; }).join("")}</ul>` : ""}
 <div class="panel mt"><h3>Bu öğretmen nasıl çalışır?</h3>
  <ul class="tinfo">
   <li><b>Yapay zekâ değildir, kural tabanlıdır.</b> Senaryodaki soruları sırayla sorar. Cevabındaki isim, şehir, meslek, yemek gibi bilgileri anahtar kelimelerle yakalar ve Türkçe konuşanların sık yaptığı gramer hatalarını tanır. Her cümleni gerçekten anlayamaz; beklenmedik bir cevapta örnek vererek devam eder.</li>
   <li><b>Seviyene göre konuşur.</b> Tamamladığın ders sayısına göre: başlangıçta Türkçe çeviri hep görünür; ileride yalnız istersen açılır.</li>
   <li><b>Programına bağlıdır.</b> "Bugünün dersi" günün kelimelerini ve ifadelerini kullanır; diğer senaryolar Kalıplar sekmesinden kalıp çalıştırır. Derslerde öğrendiğin bir kelimeyi kullanırsan fark eder.</li>
   <li><b>Telaffuz puanı yok.</b> "Benden sonra tekrar et" adımında tarayıcının duyduğunu beklenen cümleyle karşılaştırır ve farklı duyulan kelimeler için somut ipucu verir. Bu bir ses ölçümü değildir; tanıma bazen doğru söyleneni de yanlış yazabilir.</li>
   <li><b>Mikrofon ve gizlilik.</b> Ses kaydın saklanmaz. Konuşman yazıya çevrilmek için tarayıcının konuşma tanıma hizmetine gider (Chrome'da Google, Edge'de Microsoft, Safari'de Apple). Öğretmenin sesi cihazında üretilir.</li>
  </ul>
 </div>
</div></section>`, async mount(root) {
    const p = await stt.micPermission(), el = root.querySelector("#tPerm"); if (!el || !el.isConnected) return;
    if (p === "denied") { el.hidden = false; el.className = "tnote warn"; el.textContent = "Bu site için mikrofon izni kapalı. Adres çubuğundaki kilit simgesinden mikrofona izin vermezsen yalnızca yazarak cevap verebilirsin."; }
    else if (p === "prompt" && stt.sttSupported()) { el.hidden = false; el.textContent = "İlk kez konuştuğunda tarayıcı mikrofon izni isteyecek. \"İzin ver\"i seç."; }
  }};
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
  ${supportNotes().map(noteBox).join("")}
  ${stt.sttSupported() ? `<p class="note tpriv">Ses kaydın saklanmaz. Konuşman yazıya çevrilmek için tarayıcının konuşma tanıma hizmetine gider.</p>` : ""}
  <p class="tnote warn" id="tErr" hidden></p>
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
    const setState = (st, msg) => { if (!alive) return; tch.dataset.st = st; status.textContent = msg; const m = $("#tMic"); if (m) { m.classList.toggle("on", st === "listening"); m.innerHTML = st === "listening" ? `${STOPI}<span>Dur</span>` : `${MIC}<span>Konuş</span>`; m.disabled = st === "speaking" && false; } };
    const idleMsg = () => stt.sttSupported() ? "Sıra sende: mikrofona dokun ve cevap ver ya da yaz." : "Sıra sende: cevabını aşağıya yaz.";
    const showErr = m => { err.hidden = !m; err.textContent = m || ""; };
    const scrollEnd = () => { const li = log.lastElementChild; li && li.scrollIntoView({ block: "nearest", behavior: "smooth" }); };
    const trOn = () => $("#tTr").checked;

    const tBubble = r => {
      const li = document.createElement("li"); li.className = "tm t";
      li.innerHTML = `<div class="bub"><p class="en">${esc(r.en)}</p>${r.tr ? `<p class="tr ${trOn() || r.showTr ? "" : "hid"}">${esc(r.tr)}</p>` : ""}
       ${r.note ? `<p class="tfix">${esc(r.note)}</p>` : ""}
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
    async function handle(text, alts = [], label) {
      if (!sess || sess.done) return;
      showErr(""); live.hidden = true;
      uBubble(text, label);
      setState("thinking", "Cevabın değerlendiriliyor…");
      const r = respond(sess, text, alts);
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
    function persist() {
      if (saved || !sess || !sess.answered) return; saved = true;
      const S = state(), sm = summary(sess), at = new Date().toISOString();
      const nextId = arr => arr.reduce((m, x) => Math.max(m, Number.isInteger(x.id) ? x.id : 0), 0) + 1;
      S.history.push({ id: nextId(S.history), type: "teacher", ref: script.id, at, durationSec: Math.round((Date.now() - startedAt) / 1000), turns: sm.turns, answered: sm.answered, corrections: sm.corrections.length, pron: sm.pron.length, finished: sm.finished });
      sm.corrections.forEach(c => S.mistakes.push({ id: nextId(S.mistakes), ruleId: c.why.slice(0, 80), text: String(c.said).slice(0, 300), found: c.found, corrected: c.fix, src: "teacher", at }));
      if (S.mistakes.length > 300) S.mistakes.splice(0, S.mistakes.length - 300);
      save();
    }
    function finish() {
      if (!sess) return;
      listening && listening.abort(); listening = null; stt.stopListening(); tts.stop();
      persist();
      const sm = summary(sess), mins = Math.max(1, Math.round((Date.now() - startedAt) / 60000));
      $("#tAct").hidden = true; $("#tStart").hidden = true; root.querySelector(".tpriv")?.remove();
      const box = $("#tSum"); box.hidden = false;
      box.innerHTML = `<div class="panel tsum"><h2>Pratik özeti</h2>
       <p>${sm.answered}/${sm.turns} soruyu cevapladın · yaklaşık ${mins} dakika${sm.finished ? "" : " · konuşmayı erken bitirdin"}.</p>
       ${sm.corrections.length ? `<h3>Gramer düzeltmeleri</h3><ul>${sm.corrections.map(c => `<li><span class="found">“${esc(c.said)}”</span> ${esc(c.why)} <span class="fix">${esc(c.fix)}</span></li>`).join("")}</ul>` : `<p class="sc-ok">Bu konuşmada sık yapılan gramer hatalarından hiçbirini bulmadım.</p>`}
       ${sm.pron.length ? `<h3>Telaffuzda dikkat edeceklerin</h3><ul>${sm.pron.map(p => `<li>${esc(p.tip)}</li>`).join("")}</ul>` : ""}
       ${sm.usedWords.length ? `<p>Derslerden kullandığın kelimeler: <b>${sm.usedWords.map(esc).join(", ")}</b></p>` : ""}
       <p class="note">Bu pratik ilerleme kaydına eklendi. Düzeltmeler bu cihazda saklanır.</p>
       <div class="btns"><a class="btn fill" href="#ogretmen-${esc(script.id)}" id="tRestart">Yeniden başla</a><a class="btn" href="#ogretmen">Başka senaryo</a></div></div>`;
      setState("done", "Konuşma bitti.");
      $("#tRestart").onclick = e => { e.preventDefault(); location.hash = "#ogretmen"; setTimeout(() => location.hash = "#ogretmen-" + script.id, 0); };
    }

    $("#tTr").onchange = () => root.querySelectorAll(".tm.t .tr").forEach(p => p.classList.toggle("hid", !trOn()));
    $("#tStart").onclick = async () => {
      sess = createSession(script, ctx); startedAt = Date.now();
      $("#tStart").hidden = true; $("#tAct").hidden = false;
      const r = opening(sess); tBubble(r);
      await speakReply(r);
      if (alive && !sess.done) setState("idle", idleMsg());
      $("#tMic")?.focus();
    };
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
