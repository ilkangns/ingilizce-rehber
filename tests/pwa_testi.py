# PWA testleri: manifest, simgeler, service worker, internetsiz açılış, güncellemeler, yükleme düğmesi.
# Çalıştırma: proje klasöründe "python3 -m http.server 8765", sonra "BR=chromium python3 tests/pwa_testi.py"
import os, json, re, glob, datetime, subprocess, time
from PIL import Image
from playwright.sync_api import sync_playwright
BASE = "http://localhost:8765"
results = []
def check(name, cond, detail=""):
    results.append((name, bool(cond))); print(("PASS " if cond else "FAIL ") + name, "" if cond else detail)
T = datetime.date.today(); D = lambda n: str(T - datetime.timedelta(days=n))

# --- Dosya kontrolleri ---
m = json.load(open("manifest.webmanifest"))
check("Manifest: ad, kısa ad, başlangıç adresi, kapsam, tam ekran, renkler", m["name"] == "İngilizce 90 Gün" and m["short_name"] and m["start_url"].startswith("./") and m["scope"] == "./" and m["display"] == "standalone" and m["theme_color"] and m["background_color"])
sizes = {}
for ic in m["icons"]:
    im = Image.open(ic["src"]); sizes[(ic["sizes"], ic.get("purpose", "any"))] = im.size
check("Manifest simgeleri var ve boyutları doğru (192, 512, maskable 512)", sizes.get(("192x192", "any")) == (192, 192) and sizes.get(("512x512", "any")) == (512, 512) and sizes.get(("512x512", "maskable")) == (512, 512), sizes)
html = open("index.html").read()
check("index.html: manifest bağlantısı, apple-touch-icon, CSP worker-src 'self' ve manifest-src 'self'", 'rel="manifest" href="manifest.webmanifest"' in html and "apple-touch-icon" in html and "worker-src 'self'" in html and "manifest-src 'self'" in html)
sw = open("sw.js").read()
pre = re.findall(r'^  "([^"]+)"', sw, re.M)
want = sorted(glob.glob("js/**/*.js", recursive=True) + glob.glob("css/*.css") + glob.glob("icons/*.png")) + ["index.html", "manifest.webmanifest", "./"]
check("sw.js önbellek listesi bütün uygulama dosyalarını içeriyor (tools/sw_guncelle.py güncel)", set(want) <= set(pre), sorted(set(want) - set(pre)))
check("sw.js yalnızca bu sitenin GET isteklerini önbelleğe alıyor", "url.origin !== self.location.origin" in sw and 'req.method !== "GET"' in sw)

LEGACY = {"v": 2, "start": D(8), "done": {"1": D(7), "2": D(6), "3": D(5)}, "tests": {}, "srs": {}, "fav": [["Hold on", "Bekle"]], "units": {}, "activity": {D(0): 600}, "quizBest": 0,
          "speak": {"n": 0, "sum": 0, "scored": 0, "issues": 0}, "settings": {"theme": "dark", "rate": 0.9, "voice": ""}, "last": {"route": "bugun"}}

with sync_playwright() as p:
    BR = os.environ.get("BR", "chromium"); b = getattr(p, BR).launch()
    # --- Otomatik testlerde varsayılan kapalı ---
    ctx = b.new_context(); pg = ctx.new_page(); pg.goto(BASE + "/#bugun"); pg.wait_for_selector(".mods"); pg.wait_for_timeout(800)
    check("Bayrak yokken otomasyonda service worker kaydedilmiyor (diğer testler etkilenmez)", pg.evaluate("async()=>(await navigator.serviceWorker.getRegistrations()).length") == 0)
    ctx.close()

    # --- Kayıt, önbellek, internetsiz açılış ---
    # İnternet kesintisi gerçekçi biçimde taklit edilir: bu bölüm ayrı bir sunucuda (8766) çalışır, sunucu kapatılıp açılır.
    # (Playwright'ın set_offline taklidi WebKit'te istekleri service worker'a ulaşmadan kestiği için kullanılmıyor.)
    SRV = "http://localhost:8766"
    def up():
        subprocess.Popen(["python3", "-m", "http.server", "8766"], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        for _ in range(50):
            try:
                import urllib.request; urllib.request.urlopen(SRV + "/manifest.webmanifest", timeout=1); return
            except Exception: time.sleep(0.1)
    def down(): subprocess.run(["pkill", "-f", "http.server 8766"]); time.sleep(0.5)
    down(); up()
    ctx = b.new_context(); pg = ctx.new_page(); errs = []
    pg.on("pageerror", lambda e: errs.append(str(e))); pg.on("console", lambda m: errs.append(m.text) if m.type == "error" else None)
    pg.goto(SRV + "/css/style.css"); pg.evaluate("d=>{localStorage.clear();localStorage.setItem('ing90v2',JSON.stringify(d));localStorage.setItem('ing90.swtest','1')}", LEGACY)
    pg.goto(SRV + "/#bugun"); pg.wait_for_selector(".mods")
    pg.wait_for_function("async()=>!!(await navigator.serviceWorker.ready)", timeout=15000)
    pg.reload(); pg.wait_for_selector(".mods"); pg.wait_for_timeout(500)
    check("Service worker kuruldu ve sayfayı kontrol ediyor", pg.evaluate("!!navigator.serviceWorker.controller"))
    cached = pg.evaluate("async()=>{const ks=await caches.keys();const c=await caches.open(ks.find(k=>k.startsWith('ing90-')));return (await c.keys()).map(r=>new URL(r.url).pathname)}")
    check("Uygulama dosyaları önbellekte (index, app.js, öğretmen, veri dosyaları, simgeler)", all(any(x.endswith(f) for x in cached) for f in ["/index.html", "/js/app.js", "/js/views-teacher.js", "/js/data/lessons.js", "/icons/icon-512.png", "/manifest.webmanifest"]), len(cached))
    # Ağ öncelikli: çevrimiçiyken değişen dosya hemen yeni haliyle gelir
    probe = "tests/_sw_deneme.txt"; open(probe, "w").write("A")
    a1 = pg.evaluate("async()=>await (await fetch('/tests/_sw_deneme.txt')).text()")
    open(probe, "w").write("B"); t2 = os.path.getmtime(probe) + 5; os.utime(probe, (t2, t2))  # yerel sunucu saniye hassasiyetinde
    a2 = pg.evaluate("async()=>await (await fetch('/tests/_sw_deneme.txt')).text()")
    check("Ağ öncelikli: internet varken her zaman en yeni dosya geliyor (güncellemeler hemen görünür)", a1 == "A" and a2 == "B", (a1, a2))
    down()
    a3 = pg.evaluate("async()=>await (await fetch('/tests/_sw_deneme.txt')).text()")
    check("İnternet yokken son kopya önbellekten geliyor", a3 == "B", a3)
    os.remove(probe)
    try: pg.reload(); pg.wait_for_selector(".mods", timeout=15000)
    except Exception as e: print("DEBUG", pg.url, (pg.evaluate("document.body.innerText") or "")[:300], errs[-5:]); raise
    txt = pg.locator(".sum").inner_text()
    check("İNTERNET YOK: uygulama açıldı ve ilerleme yerinde (3/90 ders)", "3/90" in txt, txt[:80])
    check("İnternet yokken tema tercihi de korunuyor (koyu)", pg.evaluate("document.documentElement.dataset.theme") == "dark")
    for r, sel in [("ders-4", "#finish"), ("kaliplar", ".kp"), ("ogretmen", ".tcard"), ("kelimeler", "#vg"), ("araclar", "#bDown")]:
        pg.evaluate(f"location.hash='#{r}'"); pg.wait_for_selector(sel, timeout=8000)
    check("İnternet yokken ders, kalıplar, öğretmen, kelimeler ve araçlar açılıyor", True)
    pg.goto(SRV + "/#ders-5"); pg.wait_for_selector("#finish", timeout=15000)
    pg.click("#finish"); pg.wait_for_timeout(700)
    check("İnternet yokken ders tamamlanıp kaydediliyor", "5" in pg.evaluate("async()=>Object.keys((await import('/js/store.js')).state().done)"))
    up(); pg.goto(SRV + "/#bugun"); pg.wait_for_selector(".mods")
    check("İnternet gelince veri yerinde (4/90) ve uygulama sunucudan açılıyor", "4/90" in pg.locator(".sum").inner_text())
    # Eski sürüm önbellekleri temizleniyor
    keys = pg.evaluate("async()=>await caches.keys()")
    check("Tek önbellek sürümü tutuluyor", len([k for k in keys if k.startswith("ing90-")]) == 1, keys)
    check("Service worker testlerinde konsol hatası yok", not [e for e in errs if not re.search(r"Failed to load|ERR_|Load failed|NetworkError|internal error|Could not connect", e)], errs[:3])
    ctx.close(); down()

    # --- Manifest tarayıcıda okunuyor ---
    ctx = b.new_context(); pg = ctx.new_page(); pg.goto(BASE + "/#bugun"); pg.wait_for_selector(".mods")
    mh = pg.evaluate("async()=>{const l=document.querySelector('link[rel=manifest]');const r=await fetch(l.href);return [r.status, (await r.json()).short_name]}")
    check("Manifest sayfadan erişilebilir (CSP engellemiyor)", mh == [200, "İngilizce 90"], mh)

    # --- Yükleme düğmesi ---
    pg.goto(BASE + "/#araclar"); pg.wait_for_selector("#t-app")
    check("Araçlar: 'Uygulama olarak yükle' bölümü ve talimatlar", "Ana Ekrana Ekle" in pg.locator("#t-app").inner_text() and pg.locator("#appInstall").is_hidden())
    pg.evaluate("""()=>{const e=new Event('beforeinstallprompt');e.prompt=()=>{window.__prompted=true};e.userChoice=Promise.resolve({outcome:'accepted'});window.dispatchEvent(e)}""")
    pg.wait_for_timeout(200)
    check("Tarayıcı yüklemeye hazır olunca düğme görünüyor", pg.locator("#appInstall").is_visible())
    pg.click("#appInstall"); pg.wait_for_timeout(300)
    check("Düğme tarayıcının yükleme penceresini açıyor", pg.evaluate("window.__prompted === true") and "yükleniyor" in pg.locator("#appState").inner_text())
    pg.set_viewport_size({"width": 390, "height": 844}); pg.wait_for_timeout(200)
    check("390px: Araçlar taşmıyor", pg.evaluate("document.documentElement.scrollWidth") <= 390)
    ctx.close(); b.close()
print("\nSONUÇ:", sum(r[1] for r in results), "/", len(results), "geçti")
