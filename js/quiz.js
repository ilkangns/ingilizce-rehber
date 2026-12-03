// Ders sonu testi: 8 soru türü, açıklamalı geri bildirim, başarı yüzdesi
import { esc, matches, ICON, toast } from "./ui.js";
import { speak, ttsOk } from "./speech.js";
import { state, save, today, markActive } from "./store.js";
import * as srs from "./srs.js";

const LABEL = { mc: "Çoktan seçmeli", pick: "Doğru cümleyi seç", fill: "Boşluk doldurma", fix: "Hatalı cümleyi düzelt", tr: "Türkçeden İngilizceye", en: "İngilizceden Türkçeye", match: "Kelime eşleştirme", listen: "Dinlediğini anla" };

function shuffle(a, seed) {
  const r = a.slice(); let s = seed || 1;
  for (let i = r.length - 1; i > 0; i--) { s = s * 16807 % 2147483647; const j = s % (i + 1); [r[i], r[j]] = [r[j], r[i]]; }
  return r;
}

// Dersin el yazımı sorularına otomatik sorular eklenir
export function buildTest(L) {
  const seed = L.d * 97 + 13;
  const items = L.q.map(q => ({ type: q[0], q }));
  const ex = L.e;
  const pickEx = (k, off) => [ex[(k + off) % 10], ex[(k + off + 3) % 10], ex[(k + off + 7) % 10]];
  // İngilizceden Türkçeye
  const a = pickEx(L.d, 1);
  items.push({ type: "en", prompt: a[0][0], opts: shuffle(a.map(x => x[1]), seed), ans: a[0][1], ok: a[0][2] });
  // Dinlediğini anla (2 soru)
  [2, 5].forEach((off, n) => {
    const b = pickEx(L.d, off);
    items.push({ type: "listen", say: b[0][0], opts: shuffle(b.map(x => x[1]), seed + n + 1), ans: b[0][1], ok: b[0][2] });
  });
  // Kelime eşleştirme (4 kelime)
  const ws = shuffle(L.w, seed + 7).slice(0, 4);
  items.push({ type: "match", words: ws.map((w, i) => ({ id: `L${L.d}-${L.w.indexOf(w)}`, en: w[0], tr: w[1], ok: w[2] })), seed });
  return items;
}

export function renderTest(host, L) {
  const items = buildTest(L);
  const res = new Array(items.length).fill(null);
  host.innerHTML = `<div class="test-head"><p class="note">${items.length} soru · ${Object.keys(LABEL).length} soru türü. Yanlış cevaplarda nedeni Türkçe açıklanır; testte bilemediğin kelimeler tekrar listene eklenir.</p><div class="test-bar"><span id="tProg" style="width:0%"></span></div></div>
  <ol class="test">${items.map((it, i) => `<li class="titem" data-i="${i}"><div class="tlabel">${LABEL[it.type]}</div>${itemHtml(it, i)}<div class="tfb" aria-live="polite"></div></li>`).join("")}</ol>
  <div class="test-result" id="tRes" hidden></div>`;

  const done = (i, ok, html) => {
    if (res[i] !== null) return;
    res[i] = ok;
    const li = host.querySelector(`.titem[data-i="${i}"]`);
    li.classList.add(ok ? "is-right" : "is-wrong");
    li.querySelector(".tfb").innerHTML = html;
    const n = res.filter(x => x !== null).length;
    host.querySelector("#tProg").style.width = (n / items.length * 100) + "%";
    if (n === items.length) finish();
  };

  const finish = () => {
    const right = res.filter(Boolean).length;
    const pct = Math.round(right / items.length * 100);
    const t = state().tests[L.d] || { best: 0 };
    state().tests[L.d] = { pct, best: Math.max(pct, t.best || 0), n: items.length, date: today() };
    save(); markActive();
    const msg = pct >= 90 ? "Mükemmel! Bu konuyu oturtmuşsun." : pct >= 70 ? "İyi iş! Yanlışlarını bir kez daha okuyup tekrar et." : "Bu konuyu yarın bir kez daha tekrar etmen iyi olur. Yanlış kelimeler tekrar listende.";
    const box = host.querySelector("#tRes");
    box.hidden = false;
    box.innerHTML = `<div class="score-ring" style="--p:${pct}"><b>%${pct}</b></div><div><h3>${right} / ${items.length} doğru</h3><p>${msg}</p><button class="btn" data-retest>Testi yeniden çöz</button></div>`;
    box.querySelector("[data-retest]").onclick = () => renderTest(host, L);
    box.scrollIntoView({ behavior: "smooth", block: "center" });
  };

  host.querySelectorAll(".titem").forEach(li => {
    const i = +li.dataset.i, it = items[i];
    // Seçmeli türler
    li.querySelectorAll("[data-opt]").forEach(b => b.onclick = () => {
      if (res[i] !== null) return;
      const k = +b.dataset.opt;
      let ok, correct, expl;
      if (it.type === "mc" || it.type === "pick") { ok = k === it.q[3]; correct = it.q[2][it.q[3]]; expl = it.q[4]; }
      else { ok = it.opts[k] === it.ans; correct = it.ans; expl = it.type === "listen" ? `Duyduğun cümle: <b>${esc(it.say)}</b> <span class="o">${esc(it.ok)}</span>` : `<b>${esc(it.prompt)}</b> <span class="o">${esc(it.ok)}</span> = ${esc(it.ans)}`; }
      li.querySelectorAll("[data-opt]").forEach(x => { x.disabled = true; const v = it.opts ? it.opts[+x.dataset.opt] : it.q[2][+x.dataset.opt]; if (v === correct) x.classList.add("right"); });
      if (!ok) b.classList.add("wrong");
      done(i, ok, ok ? `<b class="good">Doğru!</b> ${expl}` : `<b class="bad">Yanlış.</b> Doğru cevap: <b>${esc(correct)}</b><br>Neden: ${expl}`);
    });
    // Yazılı türler
    const form = li.querySelector("form");
    if (form) form.onsubmit = e => {
      e.preventDefault();
      if (res[i] !== null) return;
      const val = form.elements.a.value.trim();
      if (!val) { toast("Önce cevabını yaz."); return; }
      const ans = it.q[2], first = ans.split("|")[0];
      const ok = matches(val, ans);
      form.elements.a.disabled = true; form.querySelector("button").disabled = true;
      done(i, ok, ok ? `<b class="good">Doğru!</b> ${esc(it.q[3])}` :
        `<b class="bad">Yanlış.</b> Senin cevabın: <s>${esc(val)}</s> · Doğru cevap: <b>${esc(first)}</b>${ans.includes("|") ? ` <span class="note">(başka doğru yazımlar: ${esc(ans.split("|").slice(1).join(" · "))})</span>` : ""}<br>Neden: ${esc(it.q[3])}<br><button class="link" data-override>Cevabım aslında doğru, doğru say</button>`);
      const ov = li.querySelector("[data-override]");
      if (ov) ov.onclick = () => { res[i] = true; li.classList.remove("is-wrong"); li.classList.add("is-right"); ov.replaceWith(Object.assign(document.createElement("span"), { className: "note", textContent: "Doğru sayıldı." })); recount(); };
    };
    // Dinleme
    li.querySelectorAll("[data-listen]").forEach(b => b.onclick = () => { if (!speak(it.say, !!b.dataset.slow)) li.querySelector(".fallback").hidden = false; });
    // Eşleştirme
    if (it.type === "match") setupMatch(li, it, ok => {
      if (!ok) it.words.forEach(w => { if (li.querySelector(`[data-en="${w.id}"]`).dataset.miss) srs.missed(w.id, w.en, w.tr, w.ok, `Gün ${L.d}`); });
      done(i, ok, ok ? `<b class="good">Doğru!</b> Dört kelimenin hepsini ilk denemede eşleştirdin.` : `<b class="bad">Bazı eşleşmeleri ilk denemede bulamadın.</b> Doğrular: ${it.words.map(w => `<b>${esc(w.en)}</b> = ${esc(w.tr)}`).join(" · ")}. Bu kelimeler tekrar listene eklendi.`);
    });
  });

  function recount() {
    const right = res.filter(Boolean).length, pct = Math.round(right / items.length * 100);
    const t = state().tests[L.d]; if (t) { t.pct = pct; t.best = Math.max(t.best, pct); save(); }
    const box = host.querySelector("#tRes");
    if (!box.hidden) { box.querySelector(".score-ring").style.setProperty("--p", pct); box.querySelector(".score-ring b").textContent = "%" + pct; box.querySelector("h3").textContent = `${right} / ${items.length} doğru`; }
  }
}

function itemHtml(it, i) {
  const opt = (arr) => `<div class="opts">${arr.map((o, k) => `<button class="opt" data-opt="${k}">${esc(o)}</button>`).join("")}</div>`;
  const input = (ph) => `<form class="tform"><input name="a" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="${ph}" aria-label="Cevabın"><button class="btn small" type="submit">Kontrol et</button></form>`;
  switch (it.type) {
    case "mc": return `<p class="tq">${esc(it.q[1])}</p>${opt(it.q[2])}`;
    case "pick": return `<p class="tq">${esc(it.q[1])}</p>${opt(it.q[2])}`;
    case "fill": return `<p class="tq">${esc(it.q[1])}</p>${input("Boşluğa gelen kelime(ler)")}`;
    case "fix": return `<p class="tq">Bu cümledeki hatayı düzelt: <b class="wrongs">${esc(it.q[1])}</b></p>${input("Cümlenin doğrusunu yaz")}`;
    case "tr": return `<p class="tq">İngilizceye çevir: <b>${esc(it.q[1])}</b></p>${input("İngilizce cümle")}`;
    case "en": return `<p class="tq">Bu cümlenin Türkçesi hangisi? <b>${esc(it.prompt)}</b></p>${opt(it.opts)}`;
    case "listen": return `<p class="tq">Cümleyi dinle ve anlamını seç.</p><div class="btns"><button class="btn small" data-listen>${ICON.play} Dinle</button><button class="btn small ghost" data-listen data-slow="1">${ICON.slow} Yavaş</button></div><p class="fallback note" hidden>Bu tarayıcıda ses çalışmıyor. Cümle: <b>${esc(it.say)}</b></p>${ttsOk() ? "" : `<p class="note">Bu tarayıcı sesli okumayı desteklemiyor. Cümle: <b>${esc(it.say)}</b></p>`}${opt(it.opts)}`;
    case "match": {
      const tr = it.words.slice().sort((a, b) => a.tr.localeCompare(b.tr, "tr"));
      return `<p class="tq">İngilizce kelimeye, sonra Türkçesine dokun.</p><div class="match"><div>${it.words.map(w => `<button class="opt" data-en="${w.id}">${esc(w.en)}</button>`).join("")}</div><div>${tr.map(w => `<button class="opt" data-tr="${w.id}">${esc(w.tr)}</button>`).join("")}</div></div>`;
    }
  }
}

function setupMatch(li, it, onDone) {
  let sel = null, left = it.words.length, clean = true;
  li.querySelectorAll("[data-en]").forEach(b => b.onclick = () => {
    if (b.disabled) return;
    li.querySelectorAll("[data-en]").forEach(x => x.classList.remove("sel"));
    sel = b; b.classList.add("sel");
  });
  li.querySelectorAll("[data-tr]").forEach(b => b.onclick = () => {
    if (!sel || b.disabled) return;
    if (b.dataset.tr === sel.dataset.en) {
      sel.disabled = b.disabled = true; sel.classList.remove("sel"); sel.classList.add("right"); b.classList.add("right");
      sel = null; left--;
      if (!left) onDone(clean);
    } else {
      clean = false; sel.dataset.miss = "1";
      b.classList.add("wrong"); setTimeout(() => b.classList.remove("wrong"), 600);
    }
  });
}
