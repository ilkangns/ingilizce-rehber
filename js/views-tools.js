// 12 bölüm sayfası (ilk sürümden korunan içerik) ve araçlar: arama, düzensiz fiiller, kalıp defteri, genel test, yedekleme, ayarlar
import { U, CS, IV, Q } from "./data/units.js";
import { LESSONS, lesson, VOCAB } from "./data/lessons.js";
import SCEN from "./data/scenarios.js";
import { esc, sayBtns, pp, ICON, toast, $ } from "./ui.js";
import { state, save, resetAll, today, programDay, canSave, exportBackup, parseBackup, applyBackup, undoAvailable, undoImport, storageStatus, flushNow } from "./store.js";
import * as srs from "./srs.js";
import { voiceList, setVoice, speak, ttsOk } from "./speech.js";
import { applyTheme } from "./theme.js";

/* ---------------- 12 BÖLÜM ---------------- */
export function unitView(n) {
  const i = Math.min(12, Math.max(1, n || 1)) - 1, u = U[i];
  const cur = U.findIndex(x => programDay() >= x.d[0] && programDay() <= x.d[1]);
  return { title: `Bölüm ${i + 1}`, html: `
<section class="band"><div class="wrap">
 <nav class="unit-nav scroll">${U.map((x, k) => `<a href="#bolum-${k + 1}" class="${k === i ? "cur" : ""}">${k + 1}. ${esc(x.t.split(":")[0])}${state().units[k] ? " ✓" : ""}</a>`).join("")}</nav>
 <div class="head-row"><div><p class="eyebrow-plain">Bölüm ${i + 1} · Gün ${u.d[0]}–${u.d[1]}${i === cur ? ' · <span class="here">Şu an buradasın</span>' : ""}</p><h1>${esc(u.t)}</h1><p class="lead accent">${esc(u.en)}</p></div></div>
 <div class="memo"><div class="gold"><span>Altın cümle: ezberle</span><b>${esc(u.g[0])}</b><small>${esc(u.g[1])}</small><div class="btns">${sayBtns(u.g[0], { slow: false, pp: false })}<a class="mini-btn pp light" href="${pp(u.g[0].split(/[,;.]/)[0])}" target="_blank" rel="noopener">${ICON.film}<span>Dizide izle</span></a></div></div><div><h3>Akılda tut</h3><ul class="hooks">${u.m.map(m => `<li>${esc(m)}</li>`).join("")}</ul></div></div>
 <div class="grid2 mt">
  <div><p>${esc(u.why)}</p><div class="rulebox">${u.rule.map(r => `<div>${esc(r)}</div>`).join("")}</div>
   <h3>Sık yapılan hata</h3><div class="mis"><div><span class="lbl">Yanlış</span><s>${esc(u.mis[0])}</s></div><div><span class="lbl">Doğru</span><b>${esc(u.mis[1])}</b></div><p>${esc(u.mis[2])}</p></div></div>
  <div><h3>Örnek cümleler</h3><ol class="exlist">${u.ex.map(e => `<li><div><b class="en">${esc(e[0])}</b><span class="o">${esc(e[1])}</span><span class="t">${esc(e[2])}</span></div><div class="btns">${sayBtns(e[0], { slow: false })}</div></li>`).join("")}</ol></div>
 </div>
 <div class="grid2 mt">
  <div><h3>Ayrıntılar ve ipuçları</h3><ul class="tips">${u.tips.map(t => `<li>${esc(t)}</li>`).join("")}</ul></div>
  <div><h3>Mini diyalog</h3><ol class="dlg">${u.dlg.map(d => `<li><span class="sp">${d[0]}</span><div><b>${esc(d[1])}</b><span class="t">${esc(d[2])}</span></div><button class="mini-btn" data-say="${esc(d[1])}" aria-label="Dinle">${ICON.play}</button></li>`).join("")}</ol></div>
 </div>
 <div class="vhead mt"><h3>Bölümün 10 kelimesi</h3><button class="btn small" id="hideTr" aria-pressed="false">Türkçeyi gizle</button></div>
 <div class="scroll"><table class="vocab stack" id="uvt"><thead><tr><th>Kelime</th><th>Okunuş</th><th>English meaning</th><th class="trc">Türkçe</th><th></th></tr></thead><tbody>${u.w.map(w => `<tr><td data-l="Kelime"><b>${esc(w[0])}</b></td><td data-l="Okunuş" class="o">${esc(w[1])}</td><td data-l="Meaning">${esc(w[2])}</td><td data-l="Türkçe" class="trc">${esc(w[3])}</td><td><button class="mini-btn" data-say="${esc(w[0])}" aria-label="Dinle">${ICON.play}</button></td></tr>`).join("")}</tbody></table></div>
 <div class="grid2 mt">
  <div><h3>Mini okuma</h3><p class="read">${esc(u.r[0])}</p><div class="btns">${sayBtns(u.r[0], { pp: false })}</div><details class="plain"><summary>Türkçesini göster</summary><p>${esc(u.r[1])}</p></details></div>
  <div><h3>Konuşma görevi</h3><ol class="steps">${u.s.map(t => `<li>${esc(t)}</li>`).join("")}</ol></div>
 </div>
 <h3 class="mt">Dizilerden kalıplar</h3>
 <div class="clips">${u.c.map(c => `<div class="clip"><div class="mini"><p>${esc(c[0])}</p></div><div class="cbody"><b>${esc(c[0])}</b><span class="o">${esc(c[1])}</span><span>${esc(c[2])}</span><span class="note">${esc(c[3])}</span><div class="btns">${sayBtns(c[0], { slow: false, fav: c[2] })}</div></div></div>`).join("")}</div>
 <h3 class="mt">Alıştırma: İngilizce söyle, sonra kontrol et</h3>
 <div class="prac">${u.p.map(p => `<details class="plain card"><summary>${esc(p[0])}</summary><p class="good">${esc(p[1])}</p></details>`).join("")}</div>
 <label class="done-row"><input type="checkbox" id="udone" ${state().units[i] ? "checked" : ""}> Bu bölümü tamamladım</label>
 <h3 class="mt">Bu bölümün günlük dersleri</h3>
 <div class="btns">${LESSONS.filter(l => l.d >= u.d[0] && l.d <= u.d[1]).map(l => `<a class="chip ${state().done[l.d] ? "done" : ""}" href="#ders-${l.d}">Gün ${l.d}: ${esc(l.t)}</a>`).join("")}</div>
 <div class="btns mt"><a class="btn ghost" href="#bolum-${Math.max(1, i)}">◀ Önceki bölüm</a><a class="btn ghost" href="#bolum-${Math.min(12, i + 2)}">Sonraki bölüm ▶</a></div>
</div></section>`, mount(root) {
    root.querySelector("#udone").onchange = e => { state().units[i] = e.target.checked; save(); toast(e.target.checked ? "Bölüm tamamlandı olarak işaretlendi." : "İşaret kaldırıldı."); };
    root.querySelector("#hideTr").onclick = e => { const on = root.querySelector("#uvt").classList.toggle("hidetr"); e.target.setAttribute("aria-pressed", on); e.target.textContent = on ? "Türkçeyi göster" : "Türkçeyi gizle"; };
    const cur = root.querySelector(".unit-nav .cur"); cur && cur.scrollIntoView({ block: "nearest", inline: "center" });
  }};
}

/* ---------------- ARAÇLAR ---------------- */
export function tools() {
  const s = state().settings;
  return { title: "Araçlar", html: `
<section class="band"><div class="wrap">
 <div class="head-row"><div><h1>Araçlar</h1><p class="lead">Arama, düzensiz fiiller, kalıp defteri, genel test, yedekleme ve ayarlar.</p></div></div>
 <div class="chips"><a class="chip" href="#" data-go="t-ara">Ara</a><a class="chip" href="#" data-go="t-fiil">Düzensiz fiiller</a><a class="chip" href="#" data-go="t-defter">Kalıp defteri</a><a class="chip" href="#" data-go="t-test">Genel mini test</a><a class="chip" href="#" data-go="t-yedek">Yedekleme</a><a class="chip" href="#" data-go="t-ayar">Ayarlar</a></div>

 <details class="sec" id="t-ara" open><summary><h2>Her yerde ara</h2></summary>
  <p class="note">90 dersin örnekleri, ifadeleri, kelimeleri, diyalogları, 12 bölümün kalıpları ve konuşma senaryoları içinde arar. İngilizce ya da Türkçe yazabilirsin.</p>
  <input type="search" id="q" placeholder="ör. sorry, geliyorum, have to…" aria-label="Ara" autocomplete="off">
  <ul class="res" id="res"></ul>
 </details>

 <details class="sec" id="t-fiil" open><summary><h2>En sık 44 düzensiz fiil</h2></summary>
  <p class="note">Geçmiş zaman (Gün 32-35) için 2. sütun, Present Perfect (Gün 61-68) için 3. sütun. Her gün 5 tanesini sesli oku; \"Gizle\" ile kendini test et.</p>
  <div class="btns"><button class="btn small" id="ivHide" aria-pressed="false">2. ve 3. halleri gizle</button><input id="ivq" type="search" placeholder="Fiil ara…" aria-label="Fiil ara" class="short"></div>
  <div class="scroll"><table class="stack iv" id="ivt"><thead><tr><th>Yalın</th><th>Geçmiş (V2)</th><th>3. hal (V3)</th><th>Türkçe</th><th></th></tr></thead><tbody id="ivb"></tbody></table></div>
 </details>

 <details class="sec" id="t-defter" open><summary><h2>Kalıp defterin</h2></summary>
  <p class="note">Dizide yakaladığın ya da derslerde \"Deftere\" ile işaretlediğin kalıplar. Her kalıbın yanında \"Dizide izle\" bağlantısı var; \"+ Tekrar\" ile tekrar kartına çevirebilirsin.</p>
  <form id="nf" class="nform"><label>İngilizce kalıp<input id="nEn" required placeholder="I'm on my way"></label><label>Türkçesi<input id="nTr" placeholder="Yoldayım"></label><button type="submit" class="btn fill">Ekle</button></form>
  <ul class="nlist" id="nl"></ul>
  <div class="btns"><button class="btn small" id="nCopy">Hepsini kopyala</button></div>
 </details>

 <details class="sec" id="t-test" open><summary><h2>Genel mini test</h2></summary>
  <p class="note">12 bölümden ikişer soru. En iyi skorun: <b id="qbest">${state().quizBest || 0} / ${Q.length}</b></p>
  <div class="quiz" id="quiz"></div>
  <p>Skor: <span class="score" id="score">0 / ${Q.length}</span> <button class="btn small" id="qreset">Baştan</button></p>
 </details>

 <details class="sec" id="t-yedek" open><summary><h2>Veri, yedekleme ve geri yükleme</h2></summary>
  <p>İlerlemen <b>yalnızca bu tarayıcıda ve bu cihazda</b> saklanır: tamamlanan dersler, test sonuçları, tekrar kartları, kalıp defteri, çalışma serisi, süre ve ayarlar. Başka bir cihaza ya da tarayıcıya geçerken veya tarayıcı verilerini silmeden önce JSON yedeği al.</p>
  <div class="store-status" id="bStatus"><p class="loading">Depo durumu okunuyor…</p></div>
  <div class="btns"><button class="btn fill" id="bDown">JSON yedeği indir</button><button class="btn" id="bCopy">Yedeği panoya kopyala</button><label class="btn file">Yedek dosyası seç<input type="file" id="bFile" accept="application/json,.json" hidden></label></div>
  <details class="plain"><summary>Yedeği metin olarak yapıştır</summary><textarea id="bText" rows="4" placeholder="Kopyaladığın yedek metnini buraya yapıştır"></textarea><button class="btn small" id="bPaste">Bu metni kontrol et</button></details>
  <div id="bCheck" aria-live="polite"></div>
  <div class="btns" id="bUndoRow" hidden><button class="btn small" id="bUndo">Son geri yüklemeyi geri al</button><span class="note">Geri yüklemeden önceki verin saklandı.</span></div>
  <div class="danger"><button class="btn bad small" id="bReset">Bütün ilerlemeyi sıfırla</button><p class="note">Sıfırlama bu tarayıcıdaki bütün ilerlemeyi ve ayarları siler; önce yedek alman önerilir.</p></div>
 </details>

 <details class="sec" id="t-app" open><summary><h2>Uygulama olarak yükle</h2></summary>
  <p id="appState" class="note"></p>
  <div class="btns"><button class="btn fill" id="appInstall" hidden>Ana ekrana uygulama olarak yükle</button></div>
  <ul class="tinfo">
   <li><b>Android (Chrome):</b> menüden (⋮) "Uygulamayı yükle" ya da "Ana ekrana ekle"yi seç.</li>
   <li><b>iPhone (Safari):</b> Paylaş düğmesi › "Ana Ekrana Ekle".</li>
   <li>Yüklenen uygulama bu siteyle aynı verileri kullanır; ilerlemen korunur. İnternet yokken de açılır (son açtığın içerikle). Mikrofon ve ses tarayıcıdaki gibi çalışır.</li>
  </ul>
 </details>
 <details class="sec" id="t-ayar" open><summary><h2>Ayarlar</h2></summary>
  <div class="settings">
   <label>Görünüm<select id="sTheme"><option value="auto">Sistemle aynı</option><option value="light">Açık</option><option value="dark">Koyu</option></select></label>
   <label>Program başlangıç tarihi<input type="date" id="sStart" value="${esc(state().start)}"></label>
   <label>Okuma hızı: <b id="rateV">${s.rate}</b><input type="range" id="sRate" min="0.6" max="1.2" step="0.05" value="${s.rate}"></label>
   <label>İngilizce ses<select id="sVoice"><option value="">Otomatik (Amerikan)</option></select></label>
   <button class="btn small" id="sTest">${ICON.play} Sesi dene</button>
  </div>
  ${ttsOk() ? `<p class="note">Sesler cihazına ve tarayıcına göre değişir. En doğal Amerikan sesleri genelde Chrome'da \"Google US English\", Safari'de \"Samantha\", Edge'de \"Aria / Jenny\" seslerdir.</p>` : `<p class="warnbox">Bu tarayıcı sesli okumayı desteklemiyor. Dinleme için Chrome, Edge ya da Safari kullan; dizi kesitleri için playphrase bağlantıları her yerde çalışır.</p>`}
 </details>
</div></section>`, mount(root) {
    root.querySelectorAll("[data-go]").forEach(a => a.onclick = e => { e.preventDefault(); const s = root.querySelector("#" + a.dataset.go); s.open = true; s.scrollIntoView({ behavior: "smooth" }); });
    mountSearch(root); mountVerbs(root); mountNotes(root); mountQuiz(root); mountBackup(root); mountSettings(root); mountApp(root);
  }};
}

function mountSearch(root) {
  const idx = [];
  LESSONS.forEach(L => { L.e.forEach(e => idx.push([e[0], e[1], `Gün ${L.d}`, `ders-${L.d}`])); L.n.forEach(n => idx.push([n[0], n[1], `Gün ${L.d} ifade`, `ders-${L.d}`])); L.dl.forEach(x => idx.push([x[1], x[2], `Gün ${L.d} diyalog`, `ders-${L.d}`])); });
  VOCAB.forEach(w => idx.push([w.en, w.tr + " · " + w.exEn, `Kelime · Gün ${w.d}`, `ders-${w.d}`]));
  U.forEach((u, i) => { u.c.forEach(c => idx.push([c[0], c[2], `Bölüm ${i + 1}`, `bolum-${i + 1}`])); u.ex.forEach(e => idx.push([e[0], e[2], `Bölüm ${i + 1}`, `bolum-${i + 1}`])); });
  SCEN.forEach(s => s.l.forEach(l => idx.push([l[1], l[2], `Senaryo: ${s.t}`, `konusma-${s.id}`])));
  const norm = s => s.toLocaleLowerCase("tr").normalize("NFD").replace(/[̀-ͯ]/g, "");
  root.querySelector("#q").oninput = e => {
    const f = norm(e.target.value.trim()), out = root.querySelector("#res");
    if (f.length < 2) { out.innerHTML = ""; return; }
    const hits = idx.filter(x => norm(x[0] + " " + x[1]).includes(f)).slice(0, 30);
    out.innerHTML = hits.length ? hits.map(h => `<li><span><b>${esc(h[0])}</b> <small>${esc(h[1])} · <a href="#${h[3]}">${esc(h[2])}</a></small></span><span class="btns">${sayBtns(h[0], { slow: false })}</span></li>`).join("") + (hits.length === 30 ? `<li class="note">İlk 30 sonuç gösteriliyor; aramayı daralt.</li>` : "")
      : `<li>Sonuç yok. Kalıbı doğrudan playphrase'de dene: <a class="btn small fill" href="${pp(e.target.value)}" target="_blank" rel="noopener">Dizide ara</a></li>`;
  };
}

function mountVerbs(root) {
  const draw = () => { const f = root.querySelector("#ivq").value.trim().toLowerCase();
    root.querySelector("#ivb").innerHTML = IV.filter(v => !f || v.join(" ").toLowerCase().includes(f)).map(v => `<tr><td data-l="Yalın"><b>${esc(v[0])}</b></td><td data-l="Geçmiş" class="v23">${esc(v[1])}</td><td data-l="3. hal" class="v23">${esc(v[2])}</td><td data-l="Türkçe">${esc(v[3])}</td><td><button class="mini-btn" data-say="${esc(v[0] + ", " + v[1].split(" /")[0] + ", " + v[2].split(" /")[0])}" aria-label="Dinle">${ICON.play}</button></td></tr>`).join("") || `<tr><td colspan="5">Bu listede yok.</td></tr>`; };
  draw(); root.querySelector("#ivq").oninput = draw;
  root.querySelector("#ivHide").onclick = e => { const on = root.querySelector("#ivt").classList.toggle("ivhide"); e.target.setAttribute("aria-pressed", on); e.target.textContent = on ? "Göster" : "2. ve 3. halleri gizle"; };
}

function mountNotes(root) {
  const draw = () => { const n = state().fav;
    root.querySelector("#nl").innerHTML = n.length ? n.map((x, i) => `<li><span><b>${esc(x[0])}</b>${x[1] ? " · " + esc(x[1]) : ""}</span><span class="btns">${sayBtns(x[0], { slow: false })}<button class="mini-btn" data-srs="${i}">${srs.has("F:" + x[0]) ? "Listede" : "+ Tekrar"}</button><button class="mini-btn" data-del="${i}">Sil</button></span></li>`).join("") : `<li class="note">Defterin boş. İlk kalıbını yukarıdan ekle ya da derslerde \"Deftere\" düğmesine bas.</li>`; };
  draw();
  root.querySelector("#nf").onsubmit = e => { e.preventDefault(); const en = root.querySelector("#nEn").value.trim(); if (!en) return; state().fav.unshift([en, root.querySelector("#nTr").value.trim()]); save(); draw(); e.target.reset(); toast("Deftere eklendi."); };
  root.querySelector("#nl").onclick = e => {
    const d = e.target.closest("[data-del]"), s = e.target.closest("[data-srs]");
    if (d) { state().fav.splice(+d.dataset.del, 1); save(); draw(); }
    if (s) { const x = state().fav[+s.dataset.srs]; srs.add("F:" + x[0], x[0], x[1] || "(Türkçesini kendin hatırla)", "", "Kalıp defteri"); toast("Tekrar listene eklendi."); draw(); }
  };
  root.querySelector("#nCopy").onclick = async () => { try { await navigator.clipboard.writeText(state().fav.map(n => n[0] + (n[1] ? " = " + n[1] : "")).join("\n")); toast("Kopyalandı."); } catch (e) { toast("Kopyalanamadı; listeyi seçip elle kopyala."); } };
}

function mountQuiz(root) {
  let score = 0;
  const draw = () => { score = 0; root.querySelector("#score").textContent = `0 / ${Q.length}`;
    root.querySelector("#quiz").innerHTML = Q.map((q, i) => `<div class="q"><p>${i + 1}. ${esc(q[0])}</p><div class="opts">${q[1].split("|").map((o, j) => `<button class="opt" data-q="${i}" data-o="${j}">${esc(o)}</button>`).join("")}</div></div>`).join(""); };
  draw();
  root.querySelector("#quiz").onclick = e => { const b = e.target.closest("[data-q]"); if (!b) return; const box = b.parentElement; if (box.dataset.a) return; box.dataset.a = 1;
    const q = Q[+b.dataset.q]; box.children[q[2]].classList.add("right"); if (+b.dataset.o === q[2]) score++; else b.classList.add("wrong");
    root.querySelector("#score").textContent = `${score} / ${Q.length}`;
    if ([...root.querySelectorAll("#quiz .opts")].every(o => o.dataset.a) && score > (state().quizBest || 0)) { state().quizBest = score; save(); root.querySelector("#qbest").textContent = `${score} / ${Q.length}`; } };
  root.querySelector("#qreset").onclick = draw;
}

function mountBackup(root) {
  const MODE = { idb: "IndexedDB (kalıcı depo)", local: "localStorage (yedek mod: IndexedDB açılamadı)", memory: "Yalnızca bellek: kalıcı kayıt yok" };
  const NAMES = { lessons: "tamamlanan ders", testResults: "test sonucu", vocab: "tekrar kartı", daily: "çalışma günü", notes: "defter kalıbı", profile: "profil kaydı", history: "geçmiş kaydı", mistakes: "hata kaydı" };
  const drawStatus = async () => {
    const box = root.querySelector("#bStatus"); if (!box) return;
    const st = await storageStatus();
    if (!box.isConnected) return; // kullanıcı bu arada başka sayfaya geçti
    const counts = st.counts || Object.fromEntries(Object.entries(exportBackup().counts));
    const mb = n => (n / 1048576).toFixed(n < 1048576 ? 2 : 1) + " MB";
    box.innerHTML = `<dl class="kv">
      <dt>Depo</dt><dd class="${st.mode === "idb" ? "good" : "bad"}">${esc(MODE[st.mode] || st.mode)}</dd>
      <dt>Şema sürümü</dt><dd>${st.schemaVersion}</dd>
      ${st.migratedAt ? `<dt>Taşıma</dt><dd>${esc(new Date(st.migratedAt).toLocaleString("tr-TR"))} · kaynak: ${esc(st.migratedFrom || "")} · doğrulandı</dd>` : ""}
      ${st.legacyPresent ? `<dt>Eski kopya</dt><dd>localStorage'daki eski kayıt (ing90v2) yedek olarak duruyor; taşımadan 30 gün sonra otomatik silinir.</dd>` : ""}
      <dt>Kalıcı izin</dt><dd>${st.persisted === true ? "Var: tarayıcı bu veriyi yer açmak için silmez." : st.persisted === false ? "Yok: tarayıcı yer darlığında veriyi silebilir; düzenli yedek al." : "Bilinmiyor"}</dd>
      ${st.quota ? `<dt>Kullanılan alan</dt><dd>${mb(st.quota.usage || 0)} / ${mb(st.quota.quota || 0)}</dd>` : ""}
      <dt>Kayıtlar</dt><dd>${Object.entries(counts).filter(([, n]) => n).map(([k, n]) => `${n} ${NAMES[k] || k}`).join(" · ") || "Henüz kayıt yok"}</dd></dl>
      ${st.mode !== "idb" ? `<p class="warnbox">${st.mode === "memory" ? "Bu tarayıcı veri saklamaya izin vermiyor (gizli sekme olabilir). Sekmeyi kapatmadan önce JSON yedeği al." : "IndexedDB açılamadı; ilerlemen localStorage'a kaydediliyor. Bu güvenli bir yedek moddur; IndexedDB tekrar açılınca veriler otomatik aktarılır."}</p>` : ""}`;
    const undoRow = root.querySelector("#bUndoRow"); if (undoRow) undoRow.hidden = !undoAvailable();
  };
  drawStatus();
  const json = () => JSON.stringify(exportBackup(), null, 1);
  root.querySelector("#bDown").onclick = async () => {
    await flushNow();
    try { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([json()], { type: "application/json" })); a.download = `ingilizce-90-gun-yedek-${today()}.json`; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); toast("Yedek indirildi."); }
    catch (e) { toast("İndirme başlatılamadı; \"panoya kopyala\"yı kullan."); }
  };
  root.querySelector("#bCopy").onclick = async () => { try { await navigator.clipboard.writeText(json()); toast("Yedek panoya kopyalandı. Bir not uygulamasına yapıştırıp sakla."); } catch (e) { toast("Kopyalanamadı."); } };
  // Önce doğrula ve özet göster; kullanıcı onaylamadan hiçbir şey değişmez
  const check = txt => {
    const box = root.querySelector("#bCheck");
    let p;
    try { p = parseBackup(txt); }
    catch (e) { box.innerHTML = `<p class="warnbox">Yedek reddedildi: ${esc(e.message)} Mevcut verine dokunulmadı.</p>`; return; }
    const n = p.records;
    const skipped = Object.values(p.skipped).reduce((a, b) => a + b, 0);
    box.innerHTML = `<div class="panel import-check"><h3>Yedek doğrulandı</h3><p>${esc(p.fmt)}${p.exportedAt ? ` · ${esc(new Date(p.exportedAt).toLocaleString("tr-TR"))}` : ""}</p>
      <p>${n.lessons.length} tamamlanan ders · ${n.testResults.length} test · ${n.vocab.length} tekrar kartı · ${n.notes.length} defter kalıbı · ${n.daily.length} çalışma günü</p>
      ${skipped ? `<p class="note">${skipped} geçersiz kayıt atlanacak.</p>` : ""}
      ${p.empty ? `<p class="warnbox">Bu yedek geçerli ama BOŞ: içinde hiç ilerleme yok. Geri yüklersen şu anki bütün ilerlemen silinir. Önceki veri saklanır ve geri alınabilir.</p>` : `<p><b>Geri yüklersen şu anki verin bu yedekle değiştirilir.</b> Önceki veri saklanır; istersen geri alabilirsin.</p>`}
      <div class="btns"><button class="btn ${p.empty ? "bad" : "fill"}" id="bApply">${p.empty ? "Boş yedeği yükle (ilerlemem silinsin)" : "Geri yükle"}</button><button class="btn ghost" id="bCancel">Vazgeç</button></div></div>`;
    box.querySelector("#bCancel").onclick = () => { box.innerHTML = ""; };
    box.querySelector("#bApply").onclick = async () => {
      try { const r = await applyBackup(p); applyTheme(); toast(r.savedUndo ? "Yedek geri yüklendi. İstersen geri alabilirsin." : "Yedek geri yüklendi."); box.innerHTML = `<p class="okbox">Yedek geri yüklendi ve doğrulandı.</p>`; drawStatus(); }
      catch (e) { box.innerHTML = `<p class="warnbox">Geri yüklenemedi: ${esc(e.message || e)}</p>`; }
    };
  };
  root.querySelector("#bFile").onchange = e => { const f = e.target.files[0]; if (!f) return; if (f.size > 20_000_000) { root.querySelector("#bCheck").innerHTML = `<p class="warnbox">Dosya çok büyük; bu bir yedek dosyası olamaz.</p>`; return; } const r = new FileReader(); r.onload = () => check(String(r.result)); r.onerror = () => toast("Dosya okunamadı."); r.readAsText(f); e.target.value = ""; };
  root.querySelector("#bPaste").onclick = () => { const t = root.querySelector("#bText").value.trim(); if (t) check(t); else root.querySelector("#bCheck").innerHTML = `<p class="warnbox">Yedek reddedildi: metin alanı boş. Önce yedek metnini yapıştır. Mevcut verine dokunulmadı.</p>`; };
  root.querySelector("#bUndo").onclick = async () => { try { await undoImport(); applyTheme(); toast("Geri yükleme geri alındı."); drawStatus(); } catch (e) { toast(e.message || "Geri alınamadı."); } };
  root.querySelector("#bReset").onclick = async e => {
    const b = e.currentTarget;
    if (b.dataset.sure) { try { await resetAll(); applyTheme(); toast("Bütün ilerleme sıfırlandı."); location.hash = "#bugun"; } catch (er) { toast("Sıfırlanamadı: " + (er.message || er)); } return; }
    b.dataset.sure = "1"; b.textContent = "Emin misin? Geri alınamaz. Sıfırlamak için tekrar bas.";
    setTimeout(() => { delete b.dataset.sure; b.textContent = "Bütün ilerlemeyi sıfırla"; }, 5000);
  };
}

function mountSettings(root) {
  const s = state().settings;
  root.querySelector("#sTheme").value = s.theme;
  root.querySelector("#sTheme").onchange = e => { s.theme = e.target.value; save(); applyTheme(); };
  root.querySelector("#sStart").onchange = e => { if (e.target.value) { state().start = e.target.value; save(); toast(`Başlangıç ${e.target.value}; bugün Gün ${programDay()}.`); } };
  root.querySelector("#sRate").oninput = e => { s.rate = +e.target.value; root.querySelector("#rateV").textContent = s.rate; save(); };
  const fill = () => { const sel = root.querySelector("#sVoice"); if (!sel || !sel.isConnected) return; const v = voiceList(); sel.innerHTML = `<option value="">Otomatik (Amerikan)</option>` + v.map(x => `<option value="${esc(x.name)}" ${x.name === s.voice ? "selected" : ""}>${esc(x.name)} (${esc(x.lang)})</option>`).join(""); };
  fill(); setTimeout(fill, 800);
  root.querySelector("#sVoice").onchange = e => setVoice(e.target.value);
  root.querySelector("#sTest").onclick = () => speak("Hi! I'm your English practice voice. How does this sound?");
}

/* ---------------- Uygulama olarak yükle (PWA) ---------------- */
function mountApp(root) {
  const st = root.querySelector("#appState"), btn = root.querySelector("#appInstall"); if (!st) return;
  const standalone = matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
  const draw = () => {
    if (!st.isConnected) return;
    if (standalone) { st.textContent = "Şu an uygulama olarak açıksın."; btn.hidden = true; return; }
    if (window.__installPrompt) { st.textContent = "Bu tarayıcı uygulamayı doğrudan yükleyebilir."; btn.hidden = false; return; }
    st.textContent = "Tarayıcın doğrudan yükleme düğmesi sunmuyorsa aşağıdaki adımları kullan.";
    btn.hidden = true;
  };
  draw();
  document.addEventListener("ing90-installable", draw);
  btn.onclick = async () => {
    const p = window.__installPrompt; if (!p) return;
    p.prompt();
    try { const r = await p.userChoice; if (r && r.outcome === "accepted") st.textContent = "Uygulama yükleniyor. Ana ekranında \"İngilizce 90\" simgesini bulacaksın."; } catch (e) {}
    window.__installPrompt = null; btn.hidden = true;
  };
}
