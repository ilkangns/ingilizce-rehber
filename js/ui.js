// Ortak arayüz yardımcıları
export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

// Playphrase arama bağlantısı (gerçek, çalışan arama adresi)
export const pp = s => "https://www.playphrase.me/#/search?q=" + encodeURIComponent(String(s).replace(/[?.!,;:"…↗↘]/g, "").replace(/\s+/g, " ").trim()) + "&language=en";
// Playphrase kısa kalıplarda iyi sonuç verir
export const ppFits = s => String(s).trim().split(/\s+/).length <= 7;

export const CATS = {
  g: "Günlük hayat", i: "İş hayatı", so: "Sosyal yaşam", du: "Duygular", se: "Seyahat", re: "Restoran",
  al: "Alışveriş", te: "Telefon", ev: "Ev ve aile", tk: "Teknoloji", za: "Zaman ve tarih", sa: "Sağlık",
  ul: "Ulaşım", fi: "Fiiller", si: "Sıfatlar", ph: "Phrasal verbs"
};

// Ses ve dizi düğmeleri (data-say, data-slow etkinlik yöneticisinde dinlenir)
export const sayBtns = (en, opts = {}) => {
  const e = esc(en);
  let h = `<button class="mini-btn" data-say="${e}" aria-label="Dinle: ${e}">${ICON.play}<span>Dinle</span></button>`;
  if (opts.slow !== false) h += `<button class="mini-btn" data-say="${e}" data-slow="1" aria-label="Yavaş dinle">${ICON.slow}<span>Yavaş</span></button>`;
  if (opts.pp !== false && ppFits(en)) h += `<a class="mini-btn pp" href="${pp(en)}" target="_blank" rel="noopener">${ICON.film}<span>Dizide izle</span></a>`;
  if (opts.sc !== false) h += scBtn(en);
  if (opts.fav) h += `<button class="mini-btn" data-fav="${e}" data-favtr="${esc(opts.fav)}" aria-label="Deftere ekle">${ICON.star}<span>Deftere</span></button>`;
  return h;
};

export const ICON = {
  play: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z" fill="currentColor"/></svg>',
  slow: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6v12M10 6l8 6-8 6z" stroke="currentColor" stroke-width="2" fill="none" stroke-linejoin="round"/></svg>',
  film: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2" fill="none" stroke="currentColor" stroke-width="2"/><path d="M10 9.5v5l4.5-2.5z" fill="currentColor"/></svg>',
  star: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8L3.5 9.7l5.9-.9z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>',
  mic: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3" fill="currentColor"/><path d="M5 11a7 7 0 0014 0M12 18v3" stroke="currentColor" stroke-width="2" fill="none"/></svg>',
  check: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" stroke="currentColor" stroke-width="2.5" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>'
};

// Kısa bildirim
let tt = null;
export function toast(msg) {
  let el = $("#toast");
  if (!el) { el = document.createElement("div"); el.id = "toast"; el.setAttribute("role", "status"); document.body.appendChild(el); }
  el.textContent = msg; el.classList.add("show");
  clearTimeout(tt); tt = setTimeout(() => el.classList.remove("show"), 2600);
}

export const fmtMin = sec => { const m = Math.round(sec / 60); return m < 60 ? `${m} dk` : `${Math.floor(m / 60)} sa ${m % 60} dk`; };
export const fmtDate = s => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d).toLocaleDateString("tr-TR", { day: "numeric", month: "long" }); };

// Yazılı cevap kontrolü: büyük-küçük harf, noktalama ve kısaltmalar fark etmez
const CONTR = [["i'm","i am"],["you're","you are"],["we're","we are"],["they're","they are"],["he's","he is"],["she's","she is"],["it's","it is"],["that's","that is"],["there's","there is"],["what's","what is"],["where's","where is"],["who's","who is"],["isn't","is not"],["aren't","are not"],["wasn't","was not"],["weren't","were not"],["don't","do not"],["doesn't","does not"],["didn't","did not"],["can't","cannot"],["can not","cannot"],["couldn't","could not"],["won't","will not"],["wouldn't","would not"],["shouldn't","should not"],["mustn't","must not"],["haven't","have not"],["hasn't","has not"],["i've","i have"],["you've","you have"],["we've","we have"],["they've","they have"],["i'll","i will"],["you'll","you will"],["he'll","he will"],["she'll","she will"],["we'll","we will"],["they'll","they will"],["it'll","it will"],["i'd","i would"],["you'd","you would"],["let's","let us"],["gonna","going to"],["'re"," are"],["'m"," am"]];
export function norm(s) {
  let t = String(s).toLowerCase().replace(/[’‘`´]/g, "'").replace(/[.,!?;:"]/g, " ").replace(/\s+/g, " ").trim();
  for (const [a, b] of CONTR) t = t.split(a).join(b);
  return t.replace(/\s+/g, " ").trim();
}
export const matches = (input, answers) => answers.split("|").some(a => norm(a) === norm(input));

// Konuşma kontrolü düğmeleri (speakcheck.js etkinlik yöneticisinde dinlenir)
export const scBtn = (en, label = "Söyle") => `<button class="mini-btn sc" data-sc data-expected="${esc(en)}" aria-label="Söyle ve kontrol et: ${esc(en)}">${ICON.mic}<span>${label}</span></button>`;
export const scFree = (task, label = "Konuş ve analiz et") => `<button class="btn small fill sc" data-sc data-free="1" data-task="${esc(task)}">${ICON.mic} ${label}</button>`;
