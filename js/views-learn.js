// Panel, ders programı, günlük ders ve gramer dizini
import { LESSONS, lesson, unitOf, PHASES, phaseOf, VOCAB } from "./data/lessons.js";
import SCEN from "./data/scenarios.js";
import PRON from "./data/pron.js";
import { U } from "./data/units.js";
import GRAMMAR from "./data/grammar.js";
import { esc, sayBtns, pp, ICON, toast, fmtMin, fmtDate, matches, $, scFree, scBtn } from "./ui.js";
import { scOk } from "./speakcheck.js";
import { state, save, today, addDays, programDay, streak, markActive } from "./store.js";
import * as srs from "./srs.js";
import { speak, toggleRecord, recOk } from "./speech.js";
import { renderTest } from "./quiz.js";
import { PATTERN_TOTAL, patternStats } from "./views-patterns.js";
import PATTERNS from "./data/patterns.js";

const S = () => state();
const doneCount = () => Object.keys(S().done).length;
const testStats = () => { const v = Object.values(S().tests); return { n: v.length, avg: v.length ? Math.round(v.reduce((a, b) => a + b.pct, 0) / v.length) : 0 }; };
const unitScores = () => U.map((u, i) => {
  const ts = []; for (let d = u.d[0]; d <= u.d[1]; d++) if (S().tests[d]) ts.push(S().tests[d].pct);
  return { i, name: u.t.split(":")[0], avg: ts.length ? Math.round(ts.reduce((a, b) => a + b, 0) / ts.length) : null, n: ts.length };
});
// Kaldığın yer: tamamlanmamış ilk ders (bugünden önce) ya da bugünün dersi
export const nextLesson = () => { for (let d = 1; d <= 90; d++) if (!S().done[d]) return d; return 90; };

/* ---------------- BUGÜN / PANEL ---------------- */
const ic = d => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
const MOD_IC = {
  ogretmen: ic('<rect x="9" y="2.5" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0014 0M12 18v3"/>'),
  dersler: ic('<rect x="3" y="4" width="18" height="17" rx="2"/><path d="M3 9h18M8 2v4M16 2v4"/>'),
  bolumler: ic('<path d="M4 5h6a2 2 0 012 2v13a2 2 0 00-2-2H4zM20 5h-6a2 2 0 00-2 2v13a2 2 0 012-2h6z"/>'),
  gramer: ic('<path d="M4 20l5-14h2l5 14M6.5 14h7M17 8h4M19 6v4"/>'),
  kelimeler: ic('<rect x="3" y="6" width="13" height="14" rx="2"/><path d="M8 3h11a2 2 0 012 2v12"/>'),
  konusma: ic('<path d="M21 12a8 8 0 01-11.6 7.1L4 20l1.1-4.4A8 8 0 1121 12z"/>'),
  telaffuz: ic('<path d="M4 10v4M8 7v10M12 4v16M16 8v8M20 11v2"/>'),
  tekrar: ic('<path d="M20 12a8 8 0 11-2.3-5.7M20 4v5h-5"/>'),
  kaliplar: ic('<path d="M7 7h4v4c0 3-1.5 4.5-4 5M15 7h4v4c0 3-1.5 4.5-4 5"/>'),
  araclar: ic('<path d="M14.7 6.3a4 4 0 00-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 005.4-5.4l-2.6 2.6-2.4-.6-.6-2.4z"/>')
};
export function home() {
  const day = programDay(), L = lesson(day), nx = nextLesson();
  const st = srs.stats(), ts = testStats(), dc = doneCount(), sk = streak(), sp = S().speak || { n: 0, sum: 0, scored: 0 };
  const t = today(), todaySec = S().activity[t] || 0;
  const pct = Math.round(dc / 90 * 100);
  const DAYS = ["Paz", "Pzt", "Sal", "Çar", "Per", "Cum", "Cmt"];
  const week = Array.from({ length: 7 }, (_, i) => { const d = addDays(t, i - 6); const [y, m, dd] = d.split("-").map(Number); return { d, s: S().activity[d] || 0, lbl: i === 6 ? "Bugün" : DAYS[new Date(y, m - 1, dd).getDay()] }; });
  const maxS = Math.max(1500, ...week.map(w => w.s));
  const weekSec = week.reduce((a, w) => a + w.s, 0), activeDays = week.filter(w => w.s >= 60).length;
  // Günlük hedefler: yalnızca kayıtlı veriden (süre, ders, tekrar kartları) hesaplanır
  const reviewedToday = Object.values(S().srs).filter(v => v.last === t).length, noCards = !st.total;
  const goals = [
    { t: "20 dakika çalış", d: `${fmtMin(todaySec)} / 20 dk`, done: todaySec >= 1200, p: Math.min(100, Math.round(todaySec / 1200 * 100)) },
    { t: `Gün ${day} dersini tamamla`, d: S().done[day] ? `Tamamlandı · ${fmtDate(S().done[day])}` : esc(L.t), done: !!S().done[day], href: `#ders-${day}`, cta: "Derse git" },
    ...(noCards ? [] : [{ t: "Tekrar kartlarını bitir", d: st.due ? `${st.due} kart bekliyor${reviewedToday ? ` · bugün ${reviewedToday} kart çalıştın` : ""}` : `Bekleyen kart yok${reviewedToday ? ` · bugün ${reviewedToday} kart çalıştın` : ""}`, done: !st.due, href: "#tekrar", cta: "Tekrara git" }])
  ];
  const goalsDone = goals.filter(g => g.done).length;
  const fresh = !dc && weekSec < 60 && !st.total;
  const pst = patternStats();
  const unitsDone = Object.values(S().units).filter(Boolean).length, favN = S().fav.length;
  const mods = [
    { k: "ogretmen", t: "Sesli öğretmen", d: "Senaryo seç, öğretmenle İngilizce konuş: tanışma, restoran, alışveriş, seyahat, iş hayatı ve bugünün dersi. Hatalarını konuşmayı kesmeden düzeltir.", feat: true, s: (() => { const h = (S().history || []).filter(x => x.type === "teacher"); return h.length ? `${h.length} pratik yaptın` : "Henüz pratik yapmadın"; })() },
    { k: "dersler", t: "Dersler", d: "90 günlük program: her gün konu, örnekler, diyalog ve test.", p: pct, s: `${dc}/90 ders tamamlandı` },
    { k: "bolumler", t: "Bölümler", d: "12 bölümün konu özetleri, kalıpları ve alıştırmaları.", p: Math.round(unitsDone / U.length * 100), s: `${unitsDone}/${U.length} bölüm işaretlendi` },
    { k: "gramer", t: "Gramer", d: `${GRAMMAR.length} konu: formüller, örnekler ve sık yapılan hatalar.`, s: "Konu dizini" },
    { k: "kelimeler", t: "Kelimeler", d: `${VOCAB.length} kelime, 16 kategori, okunuş ve örnek cümle.`, p: st.total ? Math.round(st.learned / st.total * 100) : undefined, s: st.total ? `${st.learned} öğrenildi · ${st.total} kart listede` : "Henüz kart eklenmedi" },
    { k: "kaliplar", t: "Kalıplar", d: `${PATTERN_TOTAL} günlük konuşma kalıbı, ${PATTERNS.length} konuya ayrılmış.`, p: pst.inList ? Math.round(pst.inList / PATTERN_TOTAL * 100) : undefined, s: pst.inList ? `${pst.inList} kalıp tekrar listende` : "Henüz tekrar listene eklenmedi" },
    { k: "konusma", t: "Konuşma", d: `${SCEN.length} günlük hayat senaryosu ile sesli pratik.`, s: sp.n ? `${sp.n} konuşma kontrolü yapıldı` : "Henüz konuşma kontrolü yok" },
    { k: "telaffuz", t: "Telaffuz", d: `${PRON.length} ses konusu: dinle, tekrarla, karşılaştır.`, s: "Ses konuları" },
    { k: "tekrar", t: "Tekrar", d: "Aralıklı tekrar ile kelime ve kalıpları unutma.", badge: st.due || "", s: st.total ? (st.due ? `${st.due} kart bugün bekliyor` : "Bugünlük tekrar bitti") : "Liste boş" },
    { k: "araclar", t: "Araçlar", d: "Arama, düzensiz fiiller, kalıp defteri, genel test, yedekleme.", s: favN ? `Kalıp defterinde ${favN} kalıp` : "Yedekleme ve ayarlar burada" }
  ];
  const us = unitScores().filter(u => u.avg !== null);
  const strong = us.filter(u => u.avg >= 80), weak = us.filter(u => u.avg < 60);
  const last = S().last.route;
  const resume = last && last !== "bugun" && last !== `ders-${day}`;
  return { title: "Bugün", html: `
<section class="hero-band">
 <div class="wrap hero-grid">
  <div class="today-card">
   <p class="eyebrow-plain">${fmtDate(t)} · ${PHASES[phaseOf(day)][2]} aşaması</p>
   <h1>Gün ${day}: ${esc(L.t)}</h1>
   <p class="lead">${esc(L.th)} · Bölüm ${unitOf(day) + 1}: ${esc(U[unitOf(day)].t)}</p>
   <div class="btns">
    <a class="btn fill" href="#ders-${day}">Bugünün dersine başla</a>
    <a class="btn" href="#ogretmen">${ICON.mic} Öğretmenle konuş</a>
    ${nx < day ? `<a class="btn" href="#ders-${nx}">Tamamlanmamış: Gün ${nx}</a>` : ""}
    ${resume ? `<a class="btn" href="#${esc(last)}">Kaldığın yerden devam et</a>` : ""}
    ${st.due ? `<a class="btn" href="#tekrar">${st.due} tekrar bekliyor</a>` : ""}
   </div>
  </div>
  ${tvHtml()}
 </div>
</section>
<section class="band" aria-labelledby="hOzet">
 <div class="wrap">
  <div class="sec-head"><h2 id="hOzet">Bugünün özeti</h2><p class="note">${fmtDate(t)} · Program günü ${day}/90</p></div>
  ${fresh ? `<div class="state-box"><div class="state-ic" aria-hidden="true">${ICON.play}</div><div><h3>Henüz çalışma kaydın yok</h3><p>İlk dersi bitirdiğinde ve çalıştıkça süre, seri, hedefler ve haftalık grafik burada dolacak.</p><a class="btn fill" href="#ders-${nx}">Gün ${nx} dersiyle başla</a></div></div>` : ""}
  <div class="sum">
   <div class="sum-i"><span>Bugünkü çalışma</span><b>${fmtMin(todaySec)}</b><small>Hedef 20 dk</small></div>
   <div class="sum-i"><span>Tamamlanan ders</span><b>${dc}<small>/90</small></b><small>%${pct} ilerleme</small></div>
   <div class="sum-i"><span>Çalışma serisi</span><b>${sk}<small> gün</small></b><small>${sk ? (todaySec ? "Bugün de çalıştın" : "Bugün çalışırsan devam eder") : "Bugün başlat"}</small></div>
   <div class="sum-i ${st.due ? "warn" : ""}"><span>Tekrar bekleyen</span><b>${st.due}</b><small>${st.total ? `${st.total} kartın var` : "Henüz kart yok"}</small></div>
  </div>
  <div class="grid2 mt-s">
   <div class="panel">
    <div class="ph"><h3>Günlük hedefler</h3><span class="pill ${goalsDone === goals.length ? "ok" : ""}">${goalsDone}/${goals.length} tamam</span></div>
    <ul class="goals">${goals.map(g => `<li class="${g.done ? "done" : ""}"><span class="gchk" aria-hidden="true">${g.done ? ICON.check : ""}</span><div><b>${g.t}</b><small>${g.d}</small>${g.p !== undefined ? `<div class="gbar" role="progressbar" aria-label="${g.t}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${g.p}"><i style="width:${g.p}%"></i></div>` : ""}</div><span class="sr-only">${g.done ? "Tamamlandı" : "Tamamlanmadı"}</span>${!g.done && g.href ? `<a class="mini-btn" href="${g.href}">${g.cta}</a>` : ""}</li>`).join("")}</ul>
    ${noCards ? `<p class="note">Tekrar hedefi, ilk dersini tamamlayınca kelime kartların eklendiğinde başlar.</p>` : ""}
   </div>
   <div class="panel">
    <div class="ph"><h3>Bu hafta</h3>${weekSec >= 60 ? `<span class="pill">${fmtMin(weekSec)} · ${activeDays}/7 gün</span>` : ""}</div>
    ${weekSec >= 60 ? `<div class="wchart" role="img" aria-label="Son 7 günün çalışma süresi: ${week.map(w => `${w.lbl} ${fmtMin(w.s)}`).join(", ")}">
     <div class="wgoal" style="bottom:calc(40px + (100% - 40px) * ${(1200 / maxS).toFixed(4)})"><span>20 dk</span></div>
     ${week.map(w => `<div class="wcol${w.d === t ? " now" : ""}"><div class="wbar"><span class="${w.s >= 1200 ? "hit" : ""}" style="height:${w.s ? Math.max(3, Math.round(w.s / maxS * 100)) : 0}%"></span></div><span class="wlbl"><small>${w.lbl}</small><em>${w.s >= 60 ? Math.round(w.s / 60) : "–"}</em></span></div>`).join("")}
    </div>
    <p class="note">Dakika olarak; sayfa açık ve ekranda görünürken geçen süre sayılır. Çizgi günlük 20 dakika hedefi.</p>` :
    `<div class="state-box sm"><div><b>Bu hafta henüz çalışma kaydı yok.</b><p class="note">Uygulama açıkken geçen süre her gün buraya eklenir.</p></div></div>`}
   </div>
  </div>
 </div>
</section>
<section class="band alt" aria-labelledby="hMod">
 <div class="wrap">
  <h2 id="hMod">Öğrenme modülleri</h2>
  <div class="mods">${mods.map(m => `<a class="mod${m.feat ? " feat" : ""}" href="#${m.k}"><span class="mod-ic" aria-hidden="true">${MOD_IC[m.k] || ""}</span><span class="mod-t">${m.t}${m.badge ? ` <span class="badge">${m.badge}</span>` : ""}</span><span class="mod-d">${m.d}</span>${m.p !== undefined ? `<span class="mod-p"><i style="width:${m.p}%"></i></span>` : ""}<span class="mod-s">${m.s}</span></a>`).join("")}</div>
 </div>
</section>
<section class="band" aria-labelledby="hGenel">
 <div class="wrap">
  <h2 id="hGenel">Genel ilerleme</h2>
  <div class="stats s3 mt-s">
   <div class="stat big"><div class="ring" style="--p:${pct}"><b>%${pct}</b></div><span>90 günlük ilerleme</span></div>
   <div class="stat"><b>${st.learned}<small>/${st.total}</small></b><span>Öğrenilen kelime ve kalıp</span></div>
   <div class="stat"><b>${ts.n}</b><span>Tamamlanan test</span></div>
   <div class="stat"><b>${ts.n ? "%" + ts.avg : "–"}</b><span>Ortalama test başarısı</span></div>
   <div class="stat"><b>${sp.n}</b><span>Konuşma kontrolü denemesi</span></div>
  </div>
  <div class="panel mt">
   <h3>Konulara göre test başarın</h3>
   ${us.length ? `<ul class="hbars">${us.map(u => `<li><span>${u.i + 1}. ${esc(u.name)}</span><div><i style="width:${u.avg}%" class="${u.avg >= 80 ? "ok" : u.avg < 60 ? "low" : ""}"></i></div><b>%${u.avg}</b></li>`).join("")}</ul>
   <p class="note">${strong.length ? `Güçlü olduğun konular: <b>${strong.map(u => esc(u.name)).join(", ")}</b>. ` : ""}${weak.length ? `Geliştirmen gerekenler: <b>${weak.map(u => esc(u.name)).join(", ")}</b>.` : ""}</p>` : `<p class="note">Ders sonu testlerini çözdükçe burada hangi konularda güçlü olduğunu ve hangilerini geliştirmen gerektiğini göreceksin.</p>`}
  </div>
  <h3 class="mt">90 günlük takvim</h3>
  <div class="cal">${LESSONS.map(l => `<a href="#ders-${l.d}" class="c p${phaseOf(l.d) + 1}${S().done[l.d] ? " done" : ""}${l.d === day ? " now" : ""}" title="Gün ${l.d}: ${esc(l.t)}${S().tests[l.d] ? " · test %" + S().tests[l.d].best : ""}">${l.d}</a>`).join("")}</div>
  <div class="legend"><span><i class="p1"></i>Gün 1–30 Temel</span><span><i class="p2"></i>31–60 Hikâye ve plan</span><span><i class="p3"></i>61–90 Akıcılık</span><span><i class="dn"></i>Tamamlandı</span><span><i class="nw"></i>Bugün</span></div>
 </div>
</section>
<section class="band alt">
 <div class="wrap">
  <h2>Her gün 20 dakika: ders böyle akar</h2>
  <div class="grid2">
   <ol class="routine">
    <li><time>0:00</time><div><b>Isınma ve tekrar</b><small>Tekrar sekmesinde bekleyen kartları çevir; dersin başındaki \"Önceki günlerden\" kutusunu sesli oku.</small></div></li>
    <li><time>0:03</time><div><b>Konu ve formüller</b><small>Türkçe açıklamayı oku, olumlu, olumsuz ve soru formülünü dinleyip tekrarla.</small></div></li>
    <li><time>0:07</time><div><b>10 örnek ve doğal ifadeler</b><small>Her cümleyi dinle, okunuşa bak, sesli tekrar et. Kısa kalıpları playphrase'de dizilerden dinle.</small></div></li>
    <li><time>0:12</time><div><b>Kelimeler ve diyalog</b><small>6 kelimeyi örnekleriyle öğren, diyaloğu iki rolde canlandır.</small></div></li>
    <li><time>0:16</time><div><b>Konuşma ve telaffuz</b><small>Konuşma görevini "Konuş ve analiz et" ile yap; hatalarını gör, gerekirse Claude'a ayrıntılı analiz ettir.</small></div></li>
    <li><time>0:18</time><div><b>Gün sonu testi</b><small>9 soruluk testi çöz, sonra \"Dersi tamamla\"ya bas.</small></div></li>
   </ol>
   <div>
    <h3>Playphrase ile gölge konuşma</h3>
    <ol class="steps">
     <li><b>\"Dizide izle\"ye bas.</b> Playphrase o kalıbın geçtiği dizi ve film sahnelerini arka arkaya oynatır.</li>
     <li><b>3–4 farklı kesit izle.</b> Aynı cümlenin farklı ağızlarda, farklı duygularla nasıl söylendiğine dikkat et.</li>
     <li><b>Durdur ve aynı tonla tekrarla.</b> Vurguyu, hızı ve kelimelerin birleşmesini (gonna, wanna, didja) taklit et.</li>
     <li><b>Kendi cümleni kur</b> ve Araçlar'daki kalıp defterine ekle.</li>
    </ol>
    <p class="note">Playphrase kısa kalıplarda en iyi sonucu verir; bu yüzden \"Dizide izle\" düğmesi 7 kelimeye kadar olan cümlelerde görünür.</p>
   </div>
  </div>
 </div>
</section>`, mount: mountTV };
}

/* Günün sahnesi: eski sürümdeki hareketli TV */
function tvHtml() {
  return `<div class="tv" aria-label="Günün sahnesi"><div class="screen">
<svg viewBox="0 0 640 290" preserveAspectRatio="xMidYMax slice" aria-hidden="true"><defs><linearGradient id="room" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1c3550"/><stop offset="1" stop-color="#0b131d"/></linearGradient><linearGradient id="win" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#27466a"/><stop offset="1" stop-color="#3b2a4d"/></linearGradient><radialGradient id="lamp" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#ffd27a" stop-opacity=".55"/><stop offset="1" stop-color="#ffd27a" stop-opacity="0"/></radialGradient></defs><rect width="640" height="290" fill="url(#room)"/><rect x="210" y="34" width="220" height="132" rx="4" fill="url(#win)"/><g id="city"></g><rect x="210" y="34" width="220" height="132" rx="4" fill="none" stroke="#0b131d" stroke-width="8"/><line x1="320" y1="34" x2="320" y2="166" stroke="#0b131d" stroke-width="6"/><circle cx="560" cy="120" r="120" fill="url(#lamp)"/><rect x="553" y="110" width="14" height="120" fill="#0a0f16"/><path d="M528 90h64l-12 28h-40z" fill="#e8b44c"/><rect x="0" y="230" width="640" height="60" fill="#0a0f16"/><path d="M150 210q170-24 340 0v40H150z" fill="#3d1720"/><rect x="140" y="236" width="360" height="22" rx="8" fill="#2a0f16"/><g fill="#05080c"><circle cx="214" cy="150" r="24"/><path d="M178 240q0-70 36-70t36 70z"/><circle cx="424" cy="146" r="26"/><path d="M384 240q0-74 40-74t40 74z"/></g></svg>
<span class="ep" id="tvEp"></span><div class="subt"><p id="tvSub"></p></div></div>
<div class="tvbar"><div><div class="tr" id="tvTr"></div><div class="ok" id="tvOk"></div></div><div class="btns"><button class="btn small ghost-dark" id="tvPrev" aria-label="Önceki">◀</button><button class="btn small ghost-dark" id="tvNext" aria-label="Sonraki">▶</button><button class="btn small ghost-dark" id="tvSay">${ICON.play} Dinle</button><a class="btn small fill" id="tvWatch" target="_blank" rel="noopener">${ICON.film} Dizide izle</a></div></div></div>`;
}
let tvTimer = null;
function mountTV(root) {
  clearInterval(tvTimer);
  const svgCity = root.querySelector("#city"); if (!svgCity) return;
  const c = []; let sd = 7; const rnd = () => (sd = sd * 16807 % 2147483647) / 2147483647;
  for (let x = 214; x < 426; x += 14) { const h = 30 + rnd() * 70; c.push(`<rect x="${x}" y="${166 - h}" width="12" height="${h}" fill="#0f1a28"/>`); for (let y = 170 - h; y < 160; y += 10) if (rnd() > .55) c.push(`<rect x="${x + 3}" y="${y}" width="3" height="4" fill="#ffd27a" opacity=".8"/>`); }
  svgCity.innerHTML = c.join("");
  const day = programDay(), L = lesson(day), ui = unitOf(day);
  const all = [...L.n.map(n => ({ en: n[0], tr: n[1], ok: n[2], ep: `Gün ${day}` })), ...U[ui].c.map(x => ({ en: x[0], tr: x[2], ok: x[1], ep: `Bölüm ${ui + 1}` }))];
  let k = 0;
  const show = () => {
    const it = all[k]; const s = root.querySelector("#tvSub"); if (!s) return clearInterval(tvTimer);
    s.classList.remove("anim"); s.innerHTML = it.en.split(" ").map((w, n) => `<span class="w" style="animation-delay:${n * .25}s">${esc(w)}</span>`).join(" ");
    void s.offsetWidth; s.classList.add("anim");
    root.querySelector("#tvEp").textContent = it.ep; root.querySelector("#tvTr").textContent = it.tr; root.querySelector("#tvOk").textContent = "Okunuş: " + it.ok;
    root.querySelector("#tvWatch").href = pp(it.en);
  };
  const go = n => { k = (k + n + all.length) % all.length; show(); };
  show();
  if (!matchMedia("(prefers-reduced-motion: reduce)").matches) tvTimer = setInterval(() => go(1), 5000);
  root.querySelector("#tvNext").onclick = () => { go(1); clearInterval(tvTimer); };
  root.querySelector("#tvPrev").onclick = () => { go(-1); clearInterval(tvTimer); };
  root.querySelector("#tvSay").onclick = () => { clearInterval(tvTimer); speak(all[k].en); };
}

/* ---------------- DERS PROGRAMI ---------------- */
export function program() {
  const day = programDay();
  return { title: "Dersler", html: `
<section class="band"><div class="wrap">
 <div class="head-row"><div><h1>90 günlük ders programı</h1><p class="lead">Her gün ayrı bir ders. 12 bölüm, 3 aşama: başlangıçtan günlük konuşmaya.</p></div>
 <div class="filters"><input type="search" id="pq" placeholder="Ders ara: past, soru, restoran…" aria-label="Ders ara"><select id="pf" aria-label="Duruma göre filtrele"><option value="all">Hepsi</option><option value="todo">Tamamlanmayanlar</option><option value="done">Tamamlananlar</option><option value="weak">Testi %70'in altında</option></select></div></div>
 <div id="plist">${U.map((u, i) => `<details class="unit-acc" ${i === unitOf(day) ? "open" : ""} data-unit="${i}"><summary><span class="ubadge">${i + 1}</span><span class="utitle">${esc(u.t)}<small>Gün ${u.d[0]}–${u.d[1]} · ${esc(u.en)}</small></span><span class="uprog">${uProg(u)}</span></summary>
 <div class="lcards">${LESSONS.filter(l => l.d >= u.d[0] && l.d <= u.d[1]).map(l => lcard(l, day)).join("")}</div>
 <p class="note">Bu bölümün hafıza kartı, dizi kalıpları ve okuma metni için: <a href="#bolum-${i + 1}">Bölüm ${i + 1} sayfası</a></p></details>`).join("")}</div>
</div></section>`, mount(root) {
    const f = () => {
      const q = root.querySelector("#pq").value.trim().toLocaleLowerCase("tr"), m = root.querySelector("#pf").value;
      root.querySelectorAll(".lcard").forEach(c => {
        const d = +c.dataset.d, L = lesson(d), t = S().tests[d];
        const text = (L.t + " " + L.th + " " + L.x).toLocaleLowerCase("tr");
        let ok = !q || text.includes(q);
        if (m === "todo") ok = ok && !S().done[d]; if (m === "done") ok = ok && !!S().done[d]; if (m === "weak") ok = ok && t && t.best < 70;
        c.hidden = !ok;
      });
      root.querySelectorAll(".unit-acc").forEach(a => { const any = [...a.querySelectorAll(".lcard")].some(c => !c.hidden); a.hidden = !any; if ((q || m !== "all") && any) a.open = true; });
    };
    root.querySelector("#pq").oninput = f; root.querySelector("#pf").onchange = f;
  }};
}
const uProg = u => { let n = 0; for (let d = u.d[0]; d <= u.d[1]; d++) if (S().done[d]) n++; const tot = u.d[1] - u.d[0] + 1; return `<i style="--w:${Math.round(n / tot * 100)}%"></i>${n}/${tot}`; };
function lcard(l, day) {
  const t = S().tests[l.d], dn = S().done[l.d];
  return `<a class="lcard${dn ? " done" : ""}${l.d === day ? " now" : ""}" href="#ders-${l.d}" data-d="${l.d}"><span class="dnum">Gün ${l.d}</span><b>${esc(l.t)}</b><small>${esc(l.th)}</small><span class="lmeta">${dn ? `<em class="ok">${ICON.check} Tamamlandı</em>` : l.d === day ? `<em class="nowtag">Bugün</em>` : ""}${t ? `<em>Test %${t.best}</em>` : ""}</span></a>`;
}

/* ---------------- GÜNLÜK DERS ---------------- */
export function lessonView(d) {
  const L = lesson(d); if (!L) return home();
  const u = unitOf(d), dn = S().done[d];
  // Önceki günlerden tekrar: 1, 3 ve 7 gün önceki derslerden birer ifade
  const back = [1, 3, 7].map(k => d - k).filter(x => x >= 1).map(x => { const P = lesson(x); const n = P.n[(d + x) % P.n.length]; return { x, n }; });
  const wid = i => `L${d}-${i}`;
  return { title: `Gün ${d}`, html: `
<section class="lesson-head"><div class="wrap">
 <nav class="crumbs"><a href="#dersler">Dersler</a> › <a href="#bolum-${u + 1}">Bölüm ${u + 1}</a> › Gün ${d}</nav>
 <div class="head-row"><div><p class="eyebrow-plain">Gün ${d} / 90 · ${esc(L.th)}</p><h1>${esc(L.t)}</h1></div>
 <div class="btns"><a class="btn ghost" href="#ders-${Math.max(1, d - 1)}" ${d === 1 ? 'aria-disabled="true"' : ""}>◀ Önceki</a><a class="btn ghost" href="#ders-${Math.min(90, d + 1)}">Sonraki ▶</a></div></div>
 <div class="lsteps">${["Konu", "Formül", "Örnekler", "İfadeler", "Hatalar", "Kelimeler", "Diyalog", "Konuşma", "Dinleme", "Test"].map((s, i) => `<a href="#" data-jump="s${i + 1}">${i + 1}. ${s}</a>`).join("")}</div>
</div></section>
<section class="band lesson"><div class="wrap lgrid">
 <div class="lmain">
 ${back.length ? `<div class="recall"><b>Önceki günlerden, sesli söyle:</b>${back.map(b => `<span><a href="#ders-${b.x}">Gün ${b.x}</a> ${esc(b.n[0])} <em>${esc(b.n[1])}</em> <button class="mini-btn" data-say="${esc(b.n[0])}" aria-label="Dinle">${ICON.play}</button></span>`).join("")}</div>` : ""}

 <details class="sec" id="s1" open><summary><h2>1. Günün konusu</h2></summary>
  <p class="big-text">${esc(L.x)}</p>
  <div class="rule"><span>English rule</span><p>${esc(L.r)}</p><div class="btns">${sayBtns(L.r, { pp: false })}</div></div>
 </details>

 <details class="sec" id="s2" open><summary><h2>2. Cümle kurma formülleri</h2></summary>
  <div class="formulas">${L.f.map(f => `<div class="fx ${f[0] === "Olumlu" ? "pos" : f[0] === "Olumsuz" ? "neg" : "que"}"><span class="ftag">${esc(f[0])}</span><code>${esc(f[1])}</code><p>${esc(f[2])}</p><div class="btns">${sayBtns(f[2].split(" → ").pop().split(" · ")[0], { pp: false })}</div></div>`).join("")}</div>
 </details>

 <details class="sec" id="s3" open><summary><h2>3. On örnek cümle</h2></summary>
  <ol class="exlist">${L.e.map(e => `<li><div><b class="en">${esc(e[0])}</b><span class="o">${esc(e[2])}</span><span class="t">${esc(e[1])}</span></div><div class="btns">${sayBtns(e[0], { fav: e[1] })}</div></li>`).join("")}</ol>
 </details>

 <details class="sec" id="s4" open><summary><h2>4. Günlük konuşmada doğal ifadeler</h2></summary>
  <div class="nat">${L.n.map(n => `<div class="natc"><b class="en">${esc(n[0])}</b><span class="o">${esc(n[2])}</span><span class="t">${esc(n[1])}</span><div class="btns">${sayBtns(n[0], { slow: false, fav: n[1] })}</div></div>`).join("")}</div>
 </details>

 <details class="sec" id="s5" open><summary><h2>5. Sık yapılan hatalar</h2></summary>
  ${L.m.map(m => `<div class="mis"><div><span class="lbl">Yanlış</span><s>${esc(m[0])}</s></div><div><span class="lbl">Doğru</span><b>${esc(m[1].split("|")[0])}</b> <button class="mini-btn" data-say="${esc(m[1].split("|")[0])}" aria-label="Dinle">${ICON.play}</button></div><p>${esc(m[2])}</p></div>`).join("")}
 </details>

 <details class="sec" id="s6" open><summary><h2>6. Günün kelimeleri</h2></summary>
  <div class="btns"><button class="btn small" id="addWords">Hepsini tekrar listeme ekle</button></div>
  <div class="wcards">${L.w.map((w, i) => `<div class="wcard"><div class="wtop"><b class="en">${esc(w[0])}</b><span class="o">${esc(w[2])}</span></div><p class="t">${esc(w[1])}</p><p class="ex">${esc(w[3])}<br><em>${esc(w[4])}</em></p><p class="use"><span>Günlük kullanım:</span> ${esc(w[5])}</p><div class="btns">${sayBtns(w[0], { slow: false })}<button class="mini-btn" data-addw="${i}">${srs.has(wid(i)) ? "Listede" : "+ Tekrar"}</button></div></div>`).join("")}</div>
 </details>

 <details class="sec" id="s7" open><summary><h2>7. Mini diyalog</h2></summary>
  <div class="btns"><button class="btn small" id="playDlg">${ICON.play} Diyaloğu baştan dinle</button></div>
  <ol class="dlg">${L.dl.map((x, i) => `<li data-li="${i}"><span class="sp">${x[0]}</span><div><b>${esc(x[1])}</b><span class="t">${esc(x[2])}</span></div><button class="mini-btn" data-say="${esc(x[1])}" aria-label="Dinle">${ICON.play}</button></li>`).join("")}</ol>
  <p class="note">İki rolde de sesli canlandır. Daha uzun senaryolar için <a href="#konusma">Konuşma</a> sekmesine bak.</p>
 </details>

 <details class="sec" id="s8" open><summary><h2>8. Konuşma görevi</h2></summary>
  <p class="task">${esc(L.s)}</p>
  <div class="sc-box" data-sc-host><div class="btns" data-rec-holder>${scFree(L.s)}<button class="btn small rec" data-rec>${ICON.mic} Sadece kaydet</button></div>
  <p class="note">"Konuş ve analiz et" konuşmanı yazıya çevirir, Türkçe konuşanların sık yaptığı gramer hatalarını işaretler ve istersen metni ayrıntılı analiz için Claude'a gönderir. ${scOk() ? "" : "Bu tarayıcıda konuşma tanıma yok; söylediklerini yazarak kontrol edebilirsin."}</p></div>
  <p class="note">${recOk() ? "Kaydın sadece bu cihazda çalınır, hiçbir yere gönderilmez." : "Bu tarayıcı ses kaydını desteklemiyor; telefonunun ses kaydedicisini kullan."}</p>
 </details>

 <details class="sec" id="s9" open><summary><h2>9. Dinleme ve telaffuz</h2></summary>
  <div class="pron-tip"><b>Telaffuz odağı:</b> ${esc(L.p)}</div>
  <div class="dict"><h3>Dikte: duyduğunu yaz</h3><p class="note">Bir cümle çalınır; duyduğunu yaz ve kontrol et.</p>
   <div class="btns"><button class="btn small" id="dPlay">${ICON.play} Cümleyi çal</button><button class="btn small ghost" id="dSlow">${ICON.slow} Yavaş</button><button class="btn small ghost" id="dNew">Başka cümle</button></div>
   <form id="dForm" class="tform"><input name="a" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Duyduğun cümle" aria-label="Duyduğun cümle"><button class="btn small" type="submit">Kontrol et</button></form><div id="dFb" class="tfb" aria-live="polite"></div></div>
  <div class="dict" data-sc-host><h3>Söyle ve kontrol et</h3><p class="note">Cümleyi oku ve sesli söyle; hangi kelimeleri doğru, hangilerini farklı söylediğini gösterir.</p><p class="say-target" id="sTarget"><b class="en">${esc(L.e[(d + 4) % 10][0])}</b> <span class="t">${esc(L.e[(d + 4) % 10][1])}</span></p>
   <div class="btns"><button class="mini-btn" id="sListen">${ICON.play}<span>Önce dinle</span></button>${scBtn(L.e[(d + 4) % 10][0], "Söyle ve kontrol et").replace('class="mini-btn sc"', 'class="btn small fill sc" id="sBtn"')}<button class="mini-btn" id="sNew"><span>Başka cümle</span></button></div></div>
  <p class="note">Sesleri ayrıntılı çalışmak için <a href="#telaffuz">Telaffuz</a> sekmesi: TH, R, V/W, bağlantılı konuşma ve daha fazlası.</p>
 </details>

 <details class="sec" id="s10" open><summary><h2>10. Gün sonu testi</h2></summary><div id="test"></div></details>

 <div class="finish">
  <button class="btn fill big" id="finish">${dn ? `${ICON.check} Tamamlandı (${fmtDate(dn)}) · tekrar işaretle` : "Dersi tamamla"}</button>
  <a class="btn" href="#ders-${Math.min(90, d + 1)}">Sonraki ders: Gün ${Math.min(90, d + 1)} ▶</a>
 </div>
 </div>
</div></section>`, mount(root) {
    S().last = { route: `ders-${d}` }; save(); markActive();
    renderTest(root.querySelector("#test"), L);
    root.querySelectorAll("[data-jump]").forEach(a => a.onclick = e => { e.preventDefault(); const s = root.querySelector("#" + a.dataset.jump); s.open = true; s.scrollIntoView({ behavior: "smooth" }); });
    root.querySelector("#addWords").onclick = () => { let n = 0; L.w.forEach((w, i) => { if (srs.add(wid(i), w[0], w[1], w[2], `Gün ${d}`)) n++; }); root.querySelectorAll("[data-addw]").forEach(b => b.textContent = "Listede"); toast(n ? `${n} kelime tekrar listene eklendi.` : "Bu kelimeler zaten listende."); };
    root.querySelectorAll("[data-addw]").forEach(b => b.onclick = () => { const i = +b.dataset.addw, w = L.w[i]; srs.add(wid(i), w[0], w[1], w[2], `Gün ${d}`); b.textContent = "Listede"; toast(`"${w[0]}" tekrar listende.`); });
    // Diyaloğu sırayla dinle
    root.querySelector("#playDlg").onclick = () => {
      const lis = [...root.querySelectorAll(".dlg li")]; let i = 0;
      const next = () => { lis.forEach(l => l.classList.remove("on")); if (i >= lis.length) return; lis[i].classList.add("on"); speak(L.dl[i][1], false, () => { i++; setTimeout(next, 350); }); };
      next();
    };
    root.querySelector("[data-rec]").onclick = e => toggleRecord(e.currentTarget, toast);
    // Dikte
    let dk = d % 10;
    const cur = () => L.e[dk];
    root.querySelector("#dPlay").onclick = () => speak(cur()[0]);
    root.querySelector("#dSlow").onclick = () => speak(cur()[0], true);
    root.querySelector("#dNew").onclick = () => { dk = (dk + 3) % 10; root.querySelector("#dFb").innerHTML = ""; root.querySelector("#dForm").reset(); speak(cur()[0]); };
    let sk = (d + 4) % 10;
    root.querySelector("#sListen").onclick = () => speak(L.e[sk][0]);
    root.querySelector("#sNew").onclick = () => { sk = (sk + 1) % 10; const e = L.e[sk]; root.querySelector("#sTarget").innerHTML = `<b class="en">${esc(e[0])}</b> <span class="t">${esc(e[1])}</span>`; root.querySelector("#sBtn").dataset.expected = e[0]; root.querySelector("#sBtn").closest("[data-sc-host]").querySelector(".scout")?.remove(); };
    root.querySelector("#dForm").onsubmit = e => {
      e.preventDefault(); const v = e.target.elements.a.value; if (!v.trim()) return toast("Önce duyduğunu yaz.");
      const ok = matches(v, cur()[0]);
      root.querySelector("#dFb").innerHTML = ok ? `<b class="good">Doğru!</b> ${esc(cur()[0])}` : `<b class="bad">Tam değil.</b> Cümle: <b>${esc(cur()[0])}</b> <span class="o">${esc(cur()[2])}</span> · ${esc(cur()[1])}`;
    };
    root.querySelector("#finish").onclick = () => {
      S().done[d] = today(); save(); markActive();
      let n = 0; L.w.forEach((w, i) => { if (srs.add(wid(i), w[0], w[1], w[2], `Gün ${d}`)) n++; });
      L.n.forEach((x, i) => { if (srs.add(`N${d}-${i}`, x[0], x[1], x[2], `Gün ${d} ifade`)) n++; });
      toast(`Gün ${d} tamamlandı! ${n ? n + " kelime ve kalıp tekrar listene eklendi." : ""}`);
      root.querySelector("#finish").innerHTML = `${ICON.check} Tamamlandı (${fmtDate(today())})`;
    };
  }};
}

/* ---------------- GRAMER DİZİNİ ---------------- */
export function grammar() {
  return { title: "Gramer", html: `
<section class="band"><div class="wrap">
 <div class="head-row"><div><h1>Gramer konuları</h1><p class="lead">Kolaydan zora 37 konu. Her konu, programdaki ilgili günlerde formüller, 10 örnek, sık hatalar ve testle anlatılıyor.</p></div>
 <div class="filters"><input type="search" id="gq" placeholder="Konu ara…" aria-label="Gramer konusu ara"><select id="gl" aria-label="Zorluk"><option value="0">Bütün seviyeler</option><option value="1">Kolay</option><option value="2">Orta</option><option value="3">Zor</option></select><label class="chk"><input type="checkbox" id="gt"> Türklerin zorlandıkları</label></div></div>
 <div class="gcards" id="glist">${GRAMMAR.map((g, i) => `<article class="gcard" data-l="${g[3]}" data-t="${g[4]}" data-s="${esc((g[0] + " " + g[1]).toLocaleLowerCase("tr"))}">
  <div class="ghead"><h3>${esc(g[0])}</h3><span class="lvl l${g[3]}">${["", "Kolay", "Orta", "Zor"][g[3]]}</span></div>
  <p>${esc(g[1])}</p>${g[4] ? `<p class="tr-hard">Türkçe konuşanların sık zorlandığı konu: ekstra örnek ve hata notları var.</p>` : ""}
  <div class="btns">${g[2].map(d => `<a class="chip ${S().done[d] ? "done" : ""}" href="#ders-${d}">Gün ${d}${S().tests[d] ? ` · %${S().tests[d].best}` : ""}</a>`).join("")}</div></article>`).join("")}</div>
</div></section>`, mount(root) {
    const f = () => { const q = root.querySelector("#gq").value.trim().toLocaleLowerCase("tr"), l = +root.querySelector("#gl").value, t = root.querySelector("#gt").checked;
      root.querySelectorAll(".gcard").forEach(c => c.hidden = !((!q || c.dataset.s.includes(q)) && (!l || +c.dataset.l === l) && (!t || c.dataset.t === "1"))); };
    root.querySelector("#gq").oninput = f; root.querySelector("#gl").onchange = f; root.querySelector("#gt").onchange = f;
  }};
}
