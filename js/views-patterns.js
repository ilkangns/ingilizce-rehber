// Kalıplar sekmesi: konulara ayrılmış günlük konuşma kalıpları
import PATTERNS, { REG } from "./data/patterns.js";
import { esc, sayBtns, toast } from "./ui.js";
import { state, save, today, markActive } from "./store.js";
import * as srs from "./srs.js";

export const PATTERN_TOTAL = PATTERNS.reduce((a, c) => a + c.items.length, 0);
const kid = (c, i) => `K:${c.id}-${i}`;
export const patternStats = () => {
  const s = state().srs; let inList = 0, learned = 0;
  for (const id in s) if (id.startsWith("K:")) { inList++; if (s[id].l >= srs.LEARNED_LEVEL) learned++; }
  return { inList, learned, total: PATTERN_TOTAL };
};
const catCount = c => c.items.reduce((a, _, i) => a + (state().srs[kid(c, i)] ? 1 : 0), 0);
const fold = s => s.toLocaleLowerCase("tr").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/ı/g, "i").replace(/[’']/g, "'");

export function patterns(start = "") {
  const cur = PATTERNS.some(c => c.id === start) ? start : "";
  const ps = patternStats();
  return { title: "Kalıplar", html: `
<section class="band"><div class="wrap">
 <div class="head-row"><div><h1>Günlük konuşma kalıpları</h1><p class="lead">${PATTERN_TOTAL} kalıp, ${PATTERNS.length} konu: tanışmadan restorana, bankadan doktora. Her kalıbı dinle, yavaş dinle, sesli söyle ve tekrar listene ekle.</p></div>
  <p class="pill">${ps.inList ? `${ps.inList} kalıp tekrar listende` : "Henüz tekrar listene kalıp eklemedin"}</p></div>
 <div class="ktools">
  <input type="search" id="kq" placeholder="Kalıp ara (İngilizce ya da Türkçe)…" aria-label="Kalıp ara">
  <select id="kr" aria-label="Üsluba göre"><option value="">Bütün üsluplar</option><option value="r">Kibar</option><option value="s">Samimi</option><option value="k">Kaba (dikkat)</option></select>
  <div class="seg" role="group" aria-label="Kendini sına"><button data-hide="none" class="on">Hepsi açık</button><button data-hide="tr">Türkçeyi gizle</button><button data-hide="en">İngilizceyi gizle</button></div>
 </div>
 <div class="chips" id="kc"><button class="chip ${cur ? "" : "on"}" data-cat="">Tümü <small>${PATTERN_TOTAL}</small></button>${PATTERNS.map(c => `<button class="chip ${cur === c.id ? "on" : ""}" data-cat="${c.id}">${esc(c.t)} <small>${c.items.length}</small></button>`).join("")}</div>
 <p class="note" id="kcount" aria-live="polite"></p>
 <div id="kl"></div>
 <p class="note mt">Kalıplar Dr. Talip Kabadayı'nın <i>Now It Is Time To Speak English!</i> (2009) kitapçığından konulara göre ayrıldı. İngilizce yazım hataları düzeltildi; Türkçe karşılıklar ve okunuşlar bu rehber için yazıldı. Okunuşlar yaklaşıktır, asıl ölçü "Dinle" ile duyduğun sestir.</p>
</div></section>`, mount(root) {
    let cat = cur, hide = "none";
    const q = root.querySelector("#kq"), rg = root.querySelector("#kr");
    const row = (c, it, i) => {
      const [en, ok, tr, note, reg] = it, id = kid(c, i), inL = !!state().srs[id];
      return `<li class="kp hide-${hide}${reg === "k" ? " rude" : ""}" data-c="${c.id}" data-i="${i}">
  <div class="kp-txt"><b class="en">${esc(en)}</b>${reg ? ` <span class="reg reg-${reg}">${REG[reg]}</span>` : ""}<span class="o">${esc(ok)}</span><span class="t">${esc(tr)}</span>${note ? `<small class="kn">${esc(note)}</small>` : ""}</div>
  ${hide !== "none" ? `<button class="mini-btn kshow" data-show>Göster</button>` : ""}
  <div class="btns">${sayBtns(en, { fav: tr })}<button class="mini-btn ${inL ? "on" : ""}" data-k>${inL ? "Tekrar listesinde" : "+ Tekrar"}</button></div></li>`;
    };
    const draw = () => {
      const term = fold(q.value.trim()), r = rg.value;
      let n = 0;
      const html = PATTERNS.filter(c => !cat || c.id === cat).map(c => {
        const rows = c.items.map((it, i) => [it, i]).filter(([it]) => (!r || it[4] === r) && (!term || fold(it[0] + " " + it[2] + " " + (it[3] || "")).includes(term)));
        if (!rows.length) return "";
        n += rows.length;
        const k = catCount(c);
        return `<section class="kcat" id="k-${c.id}"><div class="kcat-h"><h2>${esc(c.t)}</h2><span class="note">${esc(c.d)}${k ? ` · ${k}/${c.items.length} tekrarda` : ""}</span></div><ul class="klist">${rows.map(([it, i]) => row(c, it, i)).join("")}</ul></section>`;
      }).join("");
      root.querySelector("#kl").innerHTML = html || `<div class="state-box sm"><div><b>Bu aramayla eşleşen kalıp yok.</b><p class="note">Başka bir kelime dene ya da konu ve üslup filtresini "Tümü" yap.</p></div></div>`;
      root.querySelector("#kcount").textContent = `${n} kalıp gösteriliyor.` + (hide !== "none" ? " Gizli tarafı görmek için \"Göster\"e dokun." : "");
    };
    draw();
    const on = root.querySelector("#kc .chip.on"), kc = root.querySelector("#kc");
    if (on && cat) kc.scrollLeft = on.offsetLeft - kc.offsetLeft - 16;
    q.oninput = draw; rg.onchange = draw;
    root.querySelector("#kc").onclick = e => {
      const b = e.target.closest("[data-cat]"); if (!b) return; cat = b.dataset.cat;
      root.querySelectorAll("#kc .chip").forEach(c => c.classList.toggle("on", c === b));
      history.replaceState(null, "", cat ? `#kaliplar-${cat}` : "#kaliplar");
      draw();
    };
    root.querySelectorAll("[data-hide]").forEach(b => b.onclick = () => { hide = b.dataset.hide; root.querySelectorAll("[data-hide]").forEach(x => x.classList.toggle("on", x === b)); draw(); });
    root.querySelector("#kl").onclick = e => {
      const li = e.target.closest(".kp"); if (!li) return;
      const c = PATTERNS.find(x => x.id === li.dataset.c), i = +li.dataset.i, [en, ok, tr] = c.items[i], id = kid(c, i);
      if (e.target.closest("[data-show]")) { li.classList.toggle("open"); e.target.closest("[data-show]").textContent = li.classList.contains("open") ? "Gizle" : "Göster"; }
      if (e.target.closest("[data-k]")) {
        if (!srs.add(id, en, tr, ok, `Kalıplar · ${c.t}`)) { const it = state().srs[id]; it.l = 0; it.due = today(); save(); }
        markActive(); toast(`"${en}" bugün tekrar edilecekler listesinde.`);
        const b = e.target.closest("[data-k]"); b.classList.add("on"); b.textContent = "Tekrar listesinde";
      }
    };
  }};
}
