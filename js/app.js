// Uygulama: yönlendirme, gezinme ve ortak düğmeler
import { init, save, state, startTimer, programDay } from "./store.js";
import { applyTheme, toggleTheme } from "./theme.js";
import { speak } from "./speech.js";
import { toast, esc } from "./ui.js";
import { startCheck } from "./speakcheck.js";
import * as srs from "./srs.js";
import { home, program, lessonView, grammar } from "./views-learn.js";
import { vocab, speakList, scenario, pron, review } from "./views-practice.js";
import { unitView, tools } from "./views-tools.js";
import { patterns } from "./views-patterns.js";
import { teacherHome, teacherSession } from "./views-teacher.js";


const NAV = [
  ["bugun", "Bugün"], ["ogretmen", "Öğretmen"], ["dersler", "Dersler"], ["bolumler", "Bölümler"], ["gramer", "Gramer"], ["kelimeler", "Kelimeler"], ["kaliplar", "Kalıplar"],
  ["konusma", "Konuşma"], ["telaffuz", "Telaffuz"], ["tekrar", "Tekrar"], ["araclar", "Araçlar"]
];

let cleanup = null; // sayfadan çıkarken çalışacak temizlik (ör. mikrofonu kapatmak)
function route() {
  const h = (location.hash || "#bugun").slice(1);
  let m, v, tab = h.split("-")[0];
  closeMore();
  if (cleanup) { try { cleanup(); } catch (e) {} cleanup = null; }
  const main = document.getElementById("app");
  try {
  if ((m = h.match(/^ders-(\d{1,2})$/))) { v = lessonView(Math.min(90, Math.max(1, +m[1]))); tab = "dersler"; }
  else if ((m = h.match(/^bolum-(\d{1,2})$/))) { v = unitView(+m[1]); tab = "bolumler"; }
  else if ((m = h.match(/^konusma-([a-z]+)$/))) { v = scenario(m[1]); tab = "konusma"; }
  else if ((m = h.match(/^kaliplar-([a-z]+)$/))) { v = patterns(m[1]); tab = "kaliplar"; }
  else if ((m = h.match(/^ogretmen-([a-z]+)$/))) { v = teacherSession(m[1]); tab = "ogretmen"; }
  else switch (h) {
    case "dersler": v = program(); break;
    case "bolumler": v = unitView(Math.max(1, [1, 8, 15, 22, 31, 39, 46, 53, 61, 69, 76, 83].filter(x => x <= programDay()).length)); break;
    case "gramer": v = grammar(); break;
    case "kelimeler": v = vocab(); break;
    case "kaliplar": v = patterns(); break;
    case "ogretmen": v = teacherHome(); break;
    case "konusma": v = speakList(); break;
    case "telaffuz": v = pron(); break;
    case "tekrar": v = review(); break;
    case "araclar": v = tools(); break;
    default: v = home(); tab = "bugun";
  }
  main.innerHTML = v.html;
  document.title = `${v.title} · İngilizce 90 Gün`;
  if (v.mount) { const c = v.mount(main); if (typeof c === "function") cleanup = c; }
  } catch (e) {
    // Sayfa çizilemedi: anlaşılır hata ve tekrar deneme (veriye dokunulmaz)
    console.warn("Sayfa çizilemedi:", e);
    main.innerHTML = stateHtml("error", "Bu sayfa açılamadı", `Sayfa gösterilirken bir hata oldu (${esc(e.message || String(e))}). İlerlemen etkilenmedi.`, `<button class="btn fill" id="stRetry">Tekrar dene</button><a class="btn" href="#bugun">Ana sayfaya dön</a>`);
    document.title = "Hata · İngilizce 90 Gün";
    main.querySelector("#stRetry").onclick = route;
    drawNav(tab); main.focus({ preventScroll: true });
    return;
  }
  if (h !== "bugun" && !h.startsWith("ders-")) { state().last = { route: h }; save(); }
  drawNav(tab);
  window.scrollTo(0, 0);
  main.focus({ preventScroll: true });
}

// Mobil alt menü: 4 sık kullanılan bölüm + "Diğer" (kalanlar)
const BOTTOM = ["bugun", "dersler", "ogretmen", "tekrar"];
const BICON = {
  bugun: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 11l9-7 9 7v9a1 1 0 01-1 1h-5v-6H9v6H4a1 1 0 01-1-1z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>',
  dersler: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="17" rx="2" fill="none" stroke="currentColor" stroke-width="2"/><path d="M3 9h18M8 2v4M16 2v4" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
  ogretmen: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="2.5" width="6" height="11" rx="3" fill="none" stroke="currentColor" stroke-width="2"/><path d="M5 11a7 7 0 0014 0M12 18v3" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round"/></svg>',
  konusma: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21 12a8 8 0 01-11.6 7.1L4 20l1.1-4.4A8 8 0 1121 12z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>',
  tekrar: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 12a8 8 0 11-2.3-5.7M20 4v5h-5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  more: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="5" cy="12" r="2" fill="currentColor"/><circle cx="12" cy="12" r="2" fill="currentColor"/><circle cx="19" cy="12" r="2" fill="currentColor"/></svg>'
};
const navLabel = k => NAV.find(n => n[0] === k)[1];

function drawNav(active) {
  const due = srs.stats().due;
  const badge = k => k === "tekrar" && due ? ` <span class="badge">${due}</span>` : "";
  document.getElementById("nav").innerHTML = NAV.map(([k, t]) => `<a href="#${k}" class="${k === active ? "cur" : ""}" ${k === active ? 'aria-current="page"' : ""}>${t}${badge(k)}</a>`).join("");
  const inMore = !BOTTOM.includes(active);
  document.getElementById("bnav").innerHTML = BOTTOM.map(k => `<a href="#${k}" class="${k === active ? "cur" : ""}" ${k === active ? 'aria-current="page"' : ""}>${BICON[k]}<span>${navLabel(k)}</span>${k === "tekrar" && due ? `<i class="bdot">${due > 99 ? "99+" : due}</i>` : ""}</a>`).join("") +
    `<button type="button" id="moreBtn" class="${inMore ? "cur" : ""}" aria-expanded="false" aria-controls="moreSheet">${BICON.more}<span>${inMore ? navLabel(active) : "Diğer"}</span></button>`;
  document.getElementById("moreList").innerHTML = NAV.filter(([k]) => !BOTTOM.includes(k)).map(([k, t]) => `<a href="#${k}" class="${k === active ? "cur" : ""}" ${k === active ? 'aria-current="page"' : ""}>${t}</a>`).join("");
  document.getElementById("moreBtn").onclick = () => document.getElementById("moreSheet").hidden ? openMore() : closeMore();
  document.getElementById("dayChip").textContent = `Gün ${programDay()}/90`;
  const cur = document.querySelector("#nav .cur"); cur && cur.scrollIntoView({ block: "nearest", inline: "nearest" });
}
function openMore() {
  const sh = document.getElementById("moreSheet"), b = document.getElementById("moreBtn");
  sh.hidden = false; b && b.setAttribute("aria-expanded", "true");
  (sh.querySelector("a.cur") || sh.querySelector("a")).focus();
}
function closeMore(focusBtn) {
  const sh = document.getElementById("moreSheet"); if (!sh || sh.hidden) return;
  sh.hidden = true; const b = document.getElementById("moreBtn");
  if (b) { b.setAttribute("aria-expanded", "false"); if (focusBtn) b.focus(); }
}
document.addEventListener("keydown", e => { if (e.key === "Escape") closeMore(true); });
document.addEventListener("click", e => { const sh = document.getElementById("moreSheet"); if (sh && !sh.hidden && (!e.target.closest("#moreSheet,#moreBtn") || e.target.closest("#moreList a"))) closeMore(); });

// Yükleniyor / boş / hata kutusu
function stateHtml(kind, title, text, actions = "") {
  return `<div class="wrap band"><div class="state-box ${kind}" role="${kind === "error" ? "alert" : "status"}">${kind === "loading" ? '<span class="spin" aria-hidden="true"></span>' : ""}<div><h1 class="state-t">${title}</h1>${text ? `<p>${text}</p>` : ""}${actions ? `<div class="btns">${actions}</div>` : ""}</div></div></div>`;
}

// Ortak düğmeler: dinle, yavaş dinle, deftere ekle
document.addEventListener("click", e => {
  const sc = e.target.closest("[data-sc]");
  if (sc) { e.preventDefault(); startCheck(sc); return; }
  const say = e.target.closest("[data-say]");
  if (say) { e.preventDefault(); if (!speak(say.dataset.say, !!say.dataset.slow)) toast("Bu tarayıcı sesli okumayı desteklemiyor."); return; }
  const fav = e.target.closest("[data-fav]");
  if (fav) {
    const en = fav.dataset.fav, tr = fav.dataset.favtr || "";
    if (!state().fav.some(x => x[0] === en)) { state().fav.unshift([en, tr]); save(); }
    fav.classList.add("on"); toast("Kalıp defterine eklendi (Araçlar › Kalıp defteri).");
  }
});

// Depolama uyarılarını sayfanın üstünde göster (kapatılabilir)
function notice(msgs, kind = "info") {
  const box = document.getElementById("storeNotice"); if (!box || !msgs.length) return;
  box.hidden = false; box.className = "store-notice " + kind;
  box.innerHTML = "";
  const ul = document.createElement("ul");
  msgs.forEach(m => { const li = document.createElement("li"); li.textContent = m; ul.appendChild(li); });
  const close = document.createElement("button"); close.className = "mini-btn"; close.textContent = "Kapat"; close.onclick = () => { box.hidden = true; };
  box.append(ul, close);
}

async function boot() {
  window.__ing90Started = true;
  const app = document.getElementById("app");
  app.innerHTML = stateHtml("loading", "Verilerin yükleniyor…", "İlerleme kayıtların bu cihazdaki tarayıcı deposundan okunuyor.");
  app.setAttribute("aria-busy", "true");
  let r;
  try { r = await init(msg => { toast(msg); notice([msg], "warn"); }); }
  catch (e) {
    app.removeAttribute("aria-busy");
    // Depo hiç açılamadı: kullanıcıya söyle, tekrar denemeyi ya da kaydetmeden devam etmeyi seçtir
    app.innerHTML = stateHtml("error", "Verilerin yüklenemedi", `Tarayıcı deposu açılamadı (${esc(e.message || String(e))}). Kayıtlı ilerlemen silinmedi. Sayfayı yenileyerek tekrar deneyebilirsin. Gizli pencerede ya da depolama kapalıyken bu olabilir.`,
      `<button class="btn fill" id="stRetry">Tekrar dene</button><button class="btn" id="stGo">Kaydetmeden devam et</button>`);
    app.querySelector("#stRetry").onclick = () => location.reload();
    await new Promise(res => { app.querySelector("#stGo").onclick = res; });
    r = { mode: "memory", info: { warnings: ["Bu oturumda ilerleme KAYDEDİLMİYOR (depo açılamadı). Sayfayı kapatmadan önce Araçlar › Yedekleme'den JSON yedeği al."] } };
  }
  app.removeAttribute("aria-busy");
  applyTheme();
  startTimer();
  const w = r.info?.warnings || [];
  if (w.length) notice(w, r.mode === "idb" ? "info" : "warn");
  document.getElementById("themeBtn").onclick = () => { toggleTheme(); save(); applyTheme(); };
  matchMedia("(prefers-color-scheme: dark)").addEventListener?.("change", applyTheme);
  window.addEventListener("hashchange", route);
  route();
  registerSW();
}
// Service worker: uygulama olarak yükleme ve internetsiz açılış için (bkz. sw.js). Veriye dokunmaz.
function registerSW() {
  try {
    if (!("serviceWorker" in navigator) || !/^https?:$/.test(location.protocol)) return;
    // Otomatik tarayıcı testlerinde varsayılan kapalı (önbellek testleri karıştırmasın); testler ing90.swtest ile açar
    if (navigator.webdriver && !localStorage.getItem("ing90.swtest")) return;
    const go = () => navigator.serviceWorker.register("./sw.js").catch(e => console.warn("Service worker kaydedilemedi:", e));
    document.readyState === "complete" ? go() : window.addEventListener("load", go, { once: true });
  } catch (e) {}
}
// Tarayıcının "uygulamayı yükle" isteğini sakla; Araçlar › Uygulama olarak yükle düğmesi kullanır
window.addEventListener("beforeinstallprompt", e => { e.preventDefault(); window.__installPrompt = e; document.dispatchEvent(new Event("ing90-installable")); });
window.addEventListener("appinstalled", () => { window.__installPrompt = null; toast("Uygulama yüklendi. Ana ekranından açabilirsin."); });
boot();
