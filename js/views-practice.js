// Kelime kartları, konuşma pratiği, telaffuz ve aralıklı tekrar
import { VOCAB } from "./data/lessons.js";
import SCEN from "./data/scenarios.js";
import PRON from "./data/pron.js";
import { CS } from "./data/units.js";
import { esc, sayBtns, CATS, ICON, toast, pp, fmtDate, scBtn } from "./ui.js";
import { scOk } from "./speakcheck.js";
import { state, save, today, markActive } from "./store.js";
import * as srs from "./srs.js";
import { speak, stopSpeak, toggleRecord, recOk } from "./speech.js";

/* ---------------- KELİMELER ---------------- */
export function vocab() {
  const cats = Object.entries(CATS).map(([k, v]) => ({ k, v, n: VOCAB.filter(w => w.cat === k).length }));
  return { title: "Kelimeler", html: `
<section class="band"><div class="wrap">
 <div class="head-row"><div><h1>Kelime kartları</h1><p class="lead">${VOCAB.length} kelime, 16 kategori. Her kartta okunuş, örnek cümle, Türkçesi ve günlük kullanım var.</p></div></div>
 <div class="vtools">
  <input type="search" id="vq" placeholder="Kelime ara (İngilizce ya da Türkçe)…" aria-label="Kelime ara">
  <select id="vs" aria-label="Duruma göre"><option value="all">Hepsi</option><option value="new">Yeni (listede değil)</option><option value="review">Tekrar edilecekler</option><option value="learned">Öğrendiklerim</option></select>
  <div class="seg" role="group" aria-label="Test modu"><button data-hide="none" class="on">Hepsi açık</button><button data-hide="en">İngilizceyi gizle</button><button data-hide="tr">Türkçeyi gizle</button></div>
 </div>
 <div class="chips" id="vc"><button class="chip on" data-cat="">Tümü <small>${VOCAB.length}</small></button>${cats.map(c => `<button class="chip" data-cat="${c.k}">${esc(c.v)} <small>${c.n}</small></button>`).join("")}</div>
 <p class="note" id="vcount"></p>
 <div class="vgrid" id="vg"></div>
 <div class="btns center"><button class="btn" id="vmore" hidden>Daha fazla göster</button></div>
</div></section>`, mount(root) {
    let cat = "", hide = "none", shown = 48;
    const status = w => { const it = state().srs[w.id]; return !it ? "new" : it.l >= srs.LEARNED_LEVEL ? "learned" : "review"; };
    const list = () => {
      const q = root.querySelector("#vq").value.trim().toLocaleLowerCase("tr"), st = root.querySelector("#vs").value;
      return VOCAB.filter(w => (!cat || w.cat === cat) && (!q || (w.en + " " + w.tr).toLocaleLowerCase("tr").includes(q)) && (st === "all" || status(w) === st));
    };
    const card = w => { const s = status(w); return `<article class="vcard hide-${hide}" data-id="${w.id}">
      <div class="vfront"><span class="vcat">${esc(CATS[w.cat])} · <a href="#ders-${w.d}">Gün ${w.d}</a></span><b class="en">${esc(w.en)}</b><span class="o">${esc(w.ok)}</span><span class="t">${esc(w.tr)}</span></div>
      <div class="vback"><p class="ex">${esc(w.exEn)}</p><p class="ex t2">${esc(w.exTr)}</p><p class="use"><span>Günlük kullanım:</span> ${esc(w.use)}</p></div>
      <button class="reveal" data-reveal>Göster</button>
      <div class="btns">${sayBtns(w.en, { slow: false })}<button class="mini-btn ${s === "learned" ? "on" : ""}" data-learn>${ICON.check}<span>${s === "learned" ? "Öğrendim" : "Öğrendim"}</span></button><button class="mini-btn ${s === "review" ? "on" : ""}" data-rev><span>${s === "review" ? "Tekrar listesinde" : "+ Tekrar"}</span></button></div>
      <span class="vstate ${s}">${s === "new" ? "Yeni" : s === "learned" ? "Öğrenildi" : "Tekrar ediliyor"}</span></article>`; };
    const draw = () => {
      const L = list();
      root.querySelector("#vcount").textContent = `${L.length} kelime gösteriliyor.` + (hide !== "none" ? " Gizli tarafı görmek için karttaki \"Göster\"e dokun." : "");
      root.querySelector("#vg").innerHTML = L.slice(0, shown).map(card).join("") || `<p class="empty">Bu filtrede kelime yok. ${root.querySelector("#vs").value === "learned" ? "Kelimeler tekrarlarda 14 günlük aralığa ulaşınca ya da \"Öğrendim\"e basınca burada görünür." : ""}</p>`;
      root.querySelector("#vmore").hidden = L.length <= shown;
    };
    draw();
    root.querySelector("#vq").oninput = () => { shown = 48; draw(); };
    root.querySelector("#vs").onchange = () => { shown = 48; draw(); };
    root.querySelector("#vmore").onclick = () => { shown += 48; draw(); };
    root.querySelector("#vc").onclick = e => { const b = e.target.closest("[data-cat]"); if (!b) return; cat = b.dataset.cat; root.querySelectorAll("#vc .chip").forEach(c => c.classList.toggle("on", c === b)); shown = 48; draw(); };
    root.querySelectorAll("[data-hide]").forEach(b => b.onclick = () => { hide = b.dataset.hide; root.querySelectorAll("[data-hide]").forEach(x => x.classList.toggle("on", x === b)); draw(); });
    root.querySelector("#vg").onclick = e => {
      const c = e.target.closest(".vcard"); if (!c) return; const w = VOCAB.find(v => v.id === c.dataset.id);
      if (e.target.closest("[data-reveal]")) { c.classList.toggle("open"); e.target.closest("[data-reveal]").textContent = c.classList.contains("open") ? "Gizle" : "Göster"; }
      if (e.target.closest("[data-learn]")) { srs.add(w.id, w.en, w.tr, w.ok, `Gün ${w.d}`); srs.markLearned(w.id); markActive(); toast(`"${w.en}" öğrenildi olarak işaretlendi; 30 gün sonra bir kez daha sorulacak.`); draw(); }
      if (e.target.closest("[data-rev]")) { if (!srs.add(w.id, w.en, w.tr, w.ok, `Gün ${w.d}`)) { const it = state().srs[w.id]; it.l = 0; it.due = today(); save(); } toast(`"${w.en}" bugün tekrar edilecekler listesinde.`); draw(); }
    };
  }};
}

/* ---------------- KONUŞMA PRATİĞİ ---------------- */
export function speakList() {
  return { title: "Konuşma", html: `
<section class="band"><div class="wrap">
 <div class="head-row"><div><h1>Konuşma pratiği</h1><p class="lead">Gerçek hayattan 14 senaryo. Önce diyaloğu dinle, sonra bir karakteri seç: diğer karakter konuşur, sen kendi repliklerini söylersin.</p></div></div>
 <div class="scards">${SCEN.map((s, i) => `<a class="scard" href="#konusma-${s.id}"><span class="snum">${i + 1}</span><b>${esc(s.t)}</b><small>${esc(s.d)}</small><span class="smeta">${s.l.length} replik · ${esc(s.a)} ve ${esc(s.b)}</span></a>`).join("")}</div>
 <div class="panel mt"><h3>Nasıl çalışmalı?</h3><ol class="steps"><li><b>Dinle modu:</b> Bütün diyaloğu dinle, Türkçesini ve okunuşunu takip et.</li><li><b>Pratik modu:</b> \"${esc(SCEN[0].b)}\" rolünü seç. Sıra sana gelince Türkçesini görürsün; İngilizcesini sesli söyle, sonra \"Cevabı göster\" ile karşılaştır.</li><li><b>Söyle ve kontrol et:</b> Repliğini söyle; site konuşmanı yazıya çevirir, beklenen cümleyle kelime kelime karşılaştırır, yanlış duyulan kelimeler için telaffuz ipucu verir ve sık gramer hatalarını gösterir.</li><li><b>Kendini kaydet:</b> Ses tonunu orijinalle karşılaştırmak için kaydedip dinle.</li><li><b>Rolleri değiştir:</b> Aynı senaryoyu diğer karakterle tekrar et.</li></ol></div>
</div></section>` };
}

export function scenario(id) {
  const s = SCEN.find(x => x.id === id); if (!s) return speakList();
  return { title: s.t, html: `
<section class="band"><div class="wrap">
 <nav class="crumbs"><a href="#konusma">Konuşma</a> › ${esc(s.t)}</nav>
 <div class="head-row"><div><h1>${esc(s.t)}</h1><p class="lead">${esc(s.d)}</p></div>
 <div class="seg" role="group" aria-label="Mod"><button data-mode="read" class="on">Dinle ve oku</button><button data-mode="A">Pratik: ${esc(s.a)} ol</button><button data-mode="B">Pratik: ${esc(s.b)} ol</button></div></div>
 <div class="btns"><button class="btn small" id="sPlay">${ICON.play} Baştan dinle</button><button class="btn small ghost" id="sStop">Durdur</button><label class="chk"><input type="checkbox" id="sTr" checked> Türkçeyi göster</label><label class="chk"><input type="checkbox" id="sOk" checked> Okunuşu göster</label></div>
 <ol class="sdlg" id="sd"></ol>
 <div class="practice-bar" id="pbar" hidden><div class="pcheck" id="pCheck" data-sc-host><button class="btn fill sc" id="pSay" data-sc data-expected="">${ICON.mic} Repliğini söyle ve kontrol et</button><p class="note" id="pHint"></p></div><button class="btn" id="pNext">Sonraki replik ▶</button><button class="btn" id="pShow">Cevabı göster</button><span data-rec-holder><button class="btn ghost rec" id="pRec">${ICON.mic} Kendini kaydet</button></span><button class="btn ghost" id="pRestart">Baştan başla</button></div>
 <p class="note">İlgili dersler: ${s.days.map(d => `<a href="#ders-${d}">Gün ${d}</a>`).join(", ")}</p>
</div></section>`, mount(root) {
    let mode = "read", step = -1;
    const draw = () => {
      root.querySelector("#sd").innerHTML = s.l.map((l, i) => {
        const mine = mode !== "read" && l[0] === mode, hidden = mine && i > step - 1 && !(i < step);
        return `<li data-sc-host class="sl ${l[0] === "A" ? "a" : "b"} ${mine ? "mine" : ""} ${mode !== "read" && i >= step ? (i === step ? "cur" : "later") : ""}" data-i="${i}">
        <span class="who">${esc(l[0] === "A" ? s.a : s.b)}</span>
        <div class="bub"><b class="en ${mine && i >= step ? "masked" : ""}">${esc(l[1])}</b><span class="o">${esc(l[3])}</span><span class="t">${esc(l[2])}</span></div>
        <span class="lbtns"><button class="mini-btn" data-say="${esc(l[1])}" aria-label="Dinle">${ICON.play}</button>${mode === "read" ? scBtn(l[1], "") : ""}</span></li>`; }).join("");
      root.querySelector("#sd").classList.toggle("no-tr", !root.querySelector("#sTr").checked);
      root.querySelector("#sd").classList.toggle("no-ok", !root.querySelector("#sOk").checked);
      root.querySelector("#pbar").hidden = mode === "read";
    };
    const advance = () => {
      step++;
      if (step >= s.l.length) { draw(); toast("Senaryo bitti! Şimdi rolleri değiştir."); markActive(); return; }
      draw();
      const li = root.querySelector(`.sl[data-i="${step}"]`); li && li.scrollIntoView({ behavior: "smooth", block: "center" });
      if (s.l[step][0] !== mode) speak(s.l[step][1]);
      // Sıra sendeyse konuşma kontrolünü bu replik için hazırla
      const mine = s.l[step][0] === mode, pc = root.querySelector("#pCheck"), ps = root.querySelector("#pSay");
      pc.querySelector(".scout")?.remove();
      ps.hidden = !mine; ps.dataset.expected = mine ? s.l[step][1] : "";
      root.querySelector("#pHint").textContent = mine ? (scOk() ? "Sıra sende: Türkçesine bakıp İngilizcesini söyle. Bütün kelimeler tanınırsa replik açılır; açılmazsa farklı duyulan kelimelere bak ya da \"Cevabı göster\"e bas." : "Sıra sende: İngilizcesini sesli söyle, sonra \"Cevabı göster\". Bu tarayıcıda konuşma tanıma yok; yazarak kontrol edebilirsin.") : "Karşı taraf konuşuyor; dinle ve \"Sonraki\"ye bas.";
    };
    root.querySelector("#pCheck").addEventListener("sc-result", e => {
      if (e.detail.exact) { const el = root.querySelector(`.sl[data-i="${step}"] .masked`); if (el) el.classList.remove("masked"); toast("Repliğinin bütün kelimeleri tanındı. Sonraki repliğe geçebilirsin."); }
    });
    root.querySelectorAll("[data-mode]").forEach(b => b.onclick = () => { mode = b.dataset.mode; root.querySelectorAll("[data-mode]").forEach(x => x.classList.toggle("on", x === b)); stopSpeak(); step = -1; draw(); if (mode !== "read") advance(); });
    root.querySelector("#pNext").onclick = advance;
    root.querySelector("#pShow").onclick = () => { const el = root.querySelector(`.sl[data-i="${step}"] .masked`); if (el) { el.classList.remove("masked"); speak(s.l[step][1]); } else toast("Bu replik karşı tarafın; dinleyip \"Sonraki\"ye bas."); };
    root.querySelector("#pRestart").onclick = () => { step = -1; advance(); };
    root.querySelector("#pRec").onclick = e => toggleRecord(e.currentTarget, toast);
    root.querySelector("#sTr").onchange = draw; root.querySelector("#sOk").onchange = draw;
    root.querySelector("#sPlay").onclick = () => { let i = 0; const nx = () => { root.querySelectorAll(".sl").forEach(x => x.classList.remove("on")); if (i >= s.l.length) return; root.querySelector(`.sl[data-i="${i}"]`).classList.add("on"); speak(s.l[i][1], false, () => { i++; setTimeout(nx, 400); }); }; nx(); };
    root.querySelector("#sStop").onclick = stopSpeak;
    draw();
  }};
}

/* ---------------- TELAFFUZ ---------------- */
export function pron() {
  return { title: "Telaffuz", html: `
<section class="band"><div class="wrap">
 <div class="head-row"><div><h1>Dinleme ve telaffuz</h1><p class="lead">Amerikan İngilizcesinin Türkçe konuşanlara zor gelen sesleri. Her örneği dinle, yavaş dinle, kendini kaydet ve karşılaştır.</p></div></div>
 <div class="chips">${PRON.map(p => `<a class="chip" href="#" data-go="${p.id}">${esc(p.t)}</a>`).join("")}<a class="chip" href="#" data-go="cs-table">Dizi birleşmeleri tablosu</a></div>
 ${!recOk() ? `<p class="note">Bu tarayıcı ses kaydını desteklemiyor; kaydetme düğmeleri çalışmayabilir.</p>` : ""}
 ${PRON.map(p => `<details class="sec" id="p-${p.id}" ${p.id === "legend" || p.id === "th" ? "open" : ""}><summary><h2>${esc(p.t)}</h2></summary>
  <p class="big-text">${esc(p.x)}</p>
  <ul class="plist">${p.i.map(it => { const en = it[0].includes("→") ? it[1] : it[0].split(" / ")[0]; return `<li data-rec-holder><div><b class="en">${esc(it[0])}</b><span class="o">${esc(it[1])}</span><span class="t">${esc(it[2])}</span></div><div class="btns">${sayBtns(en.replace(/[↗↘]/g, ""), { pp: p.id === "connected" || p.id === "linking" })}${it[0].includes(" / ") ? `<button class="mini-btn" data-say="${esc(it[0].split(" / ")[1])}">${ICON.play}<span>2. kelime</span></button>` : ""}<button class="mini-btn rec" data-rec>${ICON.mic}<span>Kaydet</span></button></div></li>`; }).join("")}</ul>
 </details>`).join("")}
 <details class="sec" id="p-cs-table" open><summary><h2>Dizilerde neden anlamıyorsun: 12 birleşme</h2></summary>
  <p class="big-text">Yazıda \"going to\" görürsün ama dizide \"gana\" duyarsın. Bu birleşmeleri tanırsan dizilerin yarısı birden açılır. Her birini playphrase'de dinle ve aynı hızda söylemeye çalış.</p>
  <div class="scroll"><table class="stack"><thead><tr><th>Yazılan</th><th>Duyulan</th><th>Okunuş</th><th>Örnek</th><th></th></tr></thead><tbody>${CS.map(c => `<tr><td data-l="Yazılan">${esc(c[0])}</td><td data-l="Duyulan"><b>${esc(c[1])}</b></td><td data-l="Okunuş" class="o">${esc(c[2])}</td><td data-l="Örnek">${esc(c[3])}</td><td><div class="btns">${sayBtns(c[3], { slow: false, sc: false })}</div></td></tr>`).join("")}</tbody></table></div>
 </details>
</div></section>`, mount(root) {
    root.querySelectorAll("[data-go]").forEach(a => a.onclick = e => { e.preventDefault(); const s = root.querySelector("#p-" + a.dataset.go); s.open = true; s.scrollIntoView({ behavior: "smooth" }); });
    root.querySelectorAll("[data-rec]").forEach(b => b.onclick = e => toggleRecord(e.currentTarget, toast));
  }};
}

/* ---------------- TEKRAR (SRS) ---------------- */
export function review() {
  const st = srs.stats();
  const names = ["Bugün", "1 gün", "3 gün", "7 gün", "14 gün", "30 gün", "60 gün"];
  const up = Object.values(state().srs).filter(v => v.due > today()).sort((a, b) => a.due.localeCompare(b.due)).slice(0, 6);
  return { title: "Tekrar", html: `
<section class="band"><div class="wrap">
 <div class="head-row"><div><h1>Unutmamak için tekrar</h1><p class="lead">Kelime ve kalıplar öğrendiğin gün, sonra 1, 3, 7, 14 ve 30 gün sonra karşına çıkar. Bilemediklerin ertesi gün yeniden sorulur.</p></div></div>
 <div class="grid2">
  <div class="panel review-box" id="rv">
   ${st.due ? `<p class="due-big"><b>${st.due}</b> kart bugün tekrar bekliyor.</p><button class="btn fill big" id="rStart">Tekrara başla</button>` :
     st.total ? `<p class="due-big">Bugünlük tekrar yok. Harika!</p><p class="note">Sıradaki tekrarlar aşağıda. Yeni kelime eklemek için bir dersi tamamla ya da <a href="#kelimeler">Kelimeler</a>'den kart ekle.</p>` :
     `<p class="due-big">Tekrar listen henüz boş.</p><p class="note">Bir dersi \"Dersi tamamla\" ile bitirdiğinde o günün 6 kelimesi ve 4 ifadesi buraya eklenir. <a href="#kelimeler">Kelimeler</a> sayfasından da ekleyebilirsin.</p>`}
  </div>
  <div class="panel">
   <h3>Kutuların</h3>
   <ul class="hbars boxes">${st.box.map((n, i) => `<li><span>${names[i]}</span><div><i style="width:${st.total ? Math.round(n / st.total * 100) : 0}%" class="${i >= srs.LEARNED_LEVEL ? "ok" : ""}"></i></div><b>${n}</b></li>`).join("")}</ul>
   <p class="note">Toplam ${st.total} kart · ${st.learned} tanesi öğrenildi (14 günlük kutuya ulaştı).</p>
   ${up.length ? `<h3>Sıradaki tekrarlar</h3><ul class="uplist">${up.map(v => `<li><b>${esc(v.en)}</b><span>${fmtDate(v.due)}</span></li>`).join("")}</ul>` : ""}
  </div>
 </div>
 <div class="panel mt"><h3>Neden bu aralıklar?</h3><div class="rep">${[[0, "Öğrendiğin gün"], [1, "Ertesi gün"], [3, "3 gün sonra"], [7, "1 hafta sonra"], [14, "2 hafta sonra"], [30, "1 ay sonra"]].map(r => `<div><b>+${r[0]}</b><span>${r[1]}</span></div>`).join("")}</div>
 <p class="note">Beyin bir bilgiyi unutmak üzereyken tekrar edersen kalıcı olur. \"Bildim\" dersen kart bir sonraki kutuya geçer; \"Bilemedim\" dersen 1 günlük kutuya döner ve daha sık sorulur. Testte yanlış eşleştirdiğin kelimeler de otomatik olarak buraya eklenir.</p></div>
</div></section>`, mount(root) {
    const btn = root.querySelector("#rStart"); if (!btn) return;
    btn.onclick = () => runSession(root.querySelector("#rv"));
  }};
}

function runSession(box) {
  let queue = srs.dueList(), i = 0, good = 0, bad = 0;
  const again = new Set();
  const card = () => {
    if (i >= queue.length) {
      markActive();
      box.innerHTML = `<p class="due-big">Tekrar bitti!</p><p><b>${good}</b> bildin, <b>${bad}</b> bilemedin. Bilemediklerin yarın yeniden sorulacak.</p><a class="btn" href="#bugun">Panele dön</a>`;
      return;
    }
    const c = queue[i];
    box.innerHTML = `<div class="rcard"><span class="rprog">${i + 1} / ${queue.length}</span><span class="rsrc">${esc(c.src || "")}</span>
    <b class="en big">${esc(c.en)}</b><span class="o">${esc(c.ok || "")}</span>
    <div class="ans" hidden><span class="t big">${esc(c.tr)}</span></div>
    <div class="btns center">${sayBtns(c.en, { slow: false })}</div>
    <div class="btns center"><button class="btn fill" data-show>Anlamını göster</button></div>
    <div class="btns center grade" hidden><button class="btn bad" data-g="0">Bilemedim</button><button class="btn good" data-g="1">Bildim</button></div></div>`;
    speak(c.en);
    box.querySelector("[data-show]").onclick = () => { box.querySelector(".ans").hidden = false; box.querySelector("[data-show]").parentElement.hidden = true; box.querySelector(".grade").hidden = false; };
    box.querySelectorAll("[data-g]").forEach(b => b.onclick = () => {
      const knew = b.dataset.g === "1";
      if (!c.retry) srs.grade(c.id, knew);
      if (knew) good++; else { bad++; if (!again.has(c.id)) { again.add(c.id); queue.push({ ...c, retry: true }); } }
      i++; card();
    });
  };
  card();
}
