// Uygulama: yönlendirme, gezinme ve ortak düğmeler
import { init, save, state, startTimer, programDay } from "./store.js";
import { applyTheme, toggleTheme } from "./theme.js";
import { speak } from "./speech.js";
import { toast } from "./ui.js";
import { startCheck } from "./speakcheck.js";
import * as srs from "./srs.js";
import { home, program, lessonView, grammar } from "./views-learn.js";
import { vocab, speakList, scenario, pron, review } from "./views-practice.js";
import { unitView, tools } from "./views-tools.js";


const NAV = [
  ["bugun", "Bugün"], ["dersler", "Dersler"], ["bolumler", "Bölümler"], ["gramer", "Gramer"], ["kelimeler", "Kelimeler"],
  ["konusma", "Konuşma"], ["telaffuz", "Telaffuz"], ["tekrar", "Tekrar"], ["araclar", "Araçlar"]
];

function route() {
  const h = (location.hash || "#bugun").slice(1);
  let m, v, tab = h.split("-")[0];
  if ((m = h.match(/^ders-(\d{1,2})$/))) { v = lessonView(Math.min(90, Math.max(1, +m[1]))); tab = "dersler"; }
  else if ((m = h.match(/^bolum-(\d{1,2})$/))) { v = unitView(+m[1]); tab = "bolumler"; }
  else if ((m = h.match(/^konusma-([a-z]+)$/))) { v = scenario(m[1]); tab = "konusma"; }
  else switch (h) {
    case "dersler": v = program(); break;
    case "bolumler": v = unitView(Math.max(1, [1, 8, 15, 22, 31, 39, 46, 53, 61, 69, 76, 83].filter(x => x <= programDay()).length)); break;
    case "gramer": v = grammar(); break;
    case "kelimeler": v = vocab(); break;
    case "konusma": v = speakList(); break;
    case "telaffuz": v = pron(); break;
    case "tekrar": v = review(); break;
    case "araclar": v = tools(); break;
    default: v = home(); tab = "bugun";
  }
  const main = document.getElementById("app");
  main.innerHTML = v.html;
  document.title = `${v.title} · İngilizce 90 Gün`;
  if (v.mount) v.mount(main);
  if (h !== "bugun" && !h.startsWith("ders-")) { state().last = { route: h }; save(); }
  drawNav(tab);
  window.scrollTo(0, 0);
  main.focus({ preventScroll: true });
}

function drawNav(active) {
  const due = srs.stats().due;
  document.getElementById("nav").innerHTML = NAV.map(([k, t]) => `<a href="#${k}" class="${k === active ? "cur" : ""}" ${k === active ? 'aria-current="page"' : ""}>${t}${k === "tekrar" && due ? ` <span class="badge">${due}</span>` : ""}</a>`).join("");
  document.getElementById("dayChip").textContent = `Gün ${programDay()}/90`;
  const cur = document.querySelector("#nav .cur"); cur && cur.scrollIntoView({ block: "nearest", inline: "nearest" });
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
  const app = document.getElementById("app");
  app.innerHTML = '<div class="wrap band"><p class="loading">Verilerin yükleniyor…</p></div>';
  let r;
  try { r = await init(msg => { toast(msg); notice([msg], "warn"); }); }
  catch (e) { r = { mode: "memory", info: { warnings: [`Depolama başlatılamadı: ${e.message || e}. Bu oturumda ilerleme kaydedilmeyebilir; JSON yedeği al.`] } }; }
  applyTheme();
  startTimer();
  const w = r.info?.warnings || [];
  if (w.length) notice(w, r.mode === "idb" ? "info" : "warn");
  document.getElementById("themeBtn").onclick = () => { toggleTheme(); save(); applyTheme(); };
  matchMedia("(prefers-color-scheme: dark)").addEventListener?.("change", applyTheme);
  window.addEventListener("hashchange", route);
  route();
}
boot();
