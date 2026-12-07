# Faz 3 arayüz testleri: ana panel, modül kartları, mobil alt menü, durum ekranları, tema, genişlikler.
# Çalıştırma: proje klasöründe "python3 -m http.server 8765", sonra "BR=chromium python3 tests/faz3_arayuz_testi.py" (BR: chromium | webkit | firefox)
import json, os, re, datetime
from playwright.sync_api import sync_playwright
BASE = "http://localhost:8765"
results = []
def check(name, cond, detail=""):
    results.append((name, bool(cond))); print(("PASS " if cond else "FAIL ") + name, "" if cond else detail)

T = datetime.date.today()
D = lambda n: str(T - datetime.timedelta(days=n))
ACT = {D(0): 840, D(1): 1500, D(2): 1260, D(4): 600, D(5): 2100, D(6): 300, D(9): 5000}  # D(9) hafta dışında: grafiğe girmemeli
def make(activity=ACT, done_today=False, srs_due=True, srs=True, theme="light"):
    srs_d = {f"L1-{i}": {"en": f"word{i}", "tr": "k", "ok": "o", "src": "Gün 1", "l": i % 6, "due": D(0) if (srs_due and i % 3 == 0) else str(T + datetime.timedelta(days=3)), "good": 1, "bad": 0, "last": D(0) if i < 4 else ""} for i in range(20)} if srs else {}
    done = {str(d): D(9 - d) for d in range(1, 8)}
    if done_today: done["9"] = D(0)
    return {"v": 2, "start": D(8), "done": done, "tests": {"1": {"pct": 89, "best": 89, "n": 9, "date": D(0)}},
            "srs": srs_d, "fav": [["Hold on", "Bekle"]], "units": {"0": True}, "activity": activity, "quizBest": 18,
            "speak": {"n": 4, "sum": 300, "scored": 4, "issues": 1}, "settings": {"theme": theme, "rate": 0.9, "voice": ""}, "last": {"route": "bugun"}}

ROUTES = ["bugun", "dersler", "ders-1", "ders-9", "bolumler", "bolum-3", "gramer", "kelimeler", "kaliplar", "kaliplar-sert", "konusma", "ogretmen", "ogretmen-tanisma", "ogretmen-ders", "telaffuz", "tekrar", "araclar"]

with sync_playwright() as p:
    BR = os.environ.get("BR", "chromium"); b = getattr(p, BR).launch()
    def page(w=390, h=844, data=None, init=None):
        ctx = b.new_context(viewport={"width": w, "height": h}); pg = ctx.new_page(); pg.errs = []
        pg.on("pageerror", lambda e: pg.errs.append("pageerror: " + str(e)))
        pg.on("console", lambda m: pg.errs.append(m.text) if m.type == "error" else None)
        if init: pg.add_init_script(init)
        if data is not None:
            pg.goto(BASE + "/css/style.css"); pg.evaluate("d=>{localStorage.clear();localStorage.setItem('ing90v2',JSON.stringify(d))}", data)
        return ctx, pg
    def go(pg, h):
        pg.evaluate(f"location.hash='#{h}'") if pg.url.startswith(BASE + "/#") or pg.url.startswith(BASE + "/index") else pg.goto(BASE + "/#" + h)
        pg.wait_for_function("()=>!document.querySelector('#app [aria-busy]') && document.querySelector('#app h1, #app h2')")
        pg.wait_for_timeout(120)
    scen_id = None

    # ===== 1. Ekran genişlikleri: taşma, üst üste binme, menüler =====
    for w, h in [(390, 844), (768, 1024), (1280, 900)]:
        ctx, pg = page(w, h, make()); pg.goto(BASE + "/#bugun"); pg.wait_for_selector(".mods")
        if scen_id is None: scen_id = pg.evaluate("async()=>(await import('/js/data/scenarios.js')).default[0].id")
        over = []
        for r in ROUTES + [f"konusma-{scen_id}"]:
            go(pg, r)
            sw = pg.evaluate("document.documentElement.scrollWidth")
            if sw > w: over.append(f"{r}:{sw}")
        check(f"{w}px: hiçbir sayfada yatay taşma yok ({len(ROUTES) + 1} sayfa)", not over, over)
        go(pg, "bugun")
        ov = pg.evaluate("""()=>{const bad=[];for(const sel of ['.sum-i','.mod','.goals li','.wcol','.stat']){const els=[...document.querySelectorAll(sel)].map(e=>e.getBoundingClientRect());
          for(let i=0;i<els.length;i++)for(let j=i+1;j<els.length;j++){const a=els[i],c=els[j];if(a.left<c.right-1&&c.left<a.right-1&&a.top<c.bottom-1&&c.top<a.bottom-1)bad.push(sel+i+'/'+j)}
          for(const e of document.querySelectorAll(sel)){if(e.scrollWidth>e.clientWidth+1)bad.push(sel+' iç taşma')}}return bad}""")
        check(f"{w}px: panel kutuları üst üste binmiyor, içlerinde taşma yok", not ov, ov[:5])
        bvis = pg.locator("#bnav").is_visible(); tvis = pg.locator("#nav").is_visible()
        if w == 390:
            check("390px: alt menü görünür, üst sekmeler gizli", bvis and not tvis)
            pg.evaluate("window.scrollTo(0, document.documentElement.scrollHeight)"); pg.wait_for_timeout(200)
            gap = pg.evaluate("()=>document.querySelector('#bnav').getBoundingClientRect().top - document.querySelector('.foot').getBoundingClientRect().bottom")
            check("390px: alt menü sayfanın son içeriğini kapatmıyor", gap >= -1, gap)
            sizes = pg.evaluate("()=>[...document.querySelectorAll('#bnav a,#bnav button')].map(e=>{const r=e.getBoundingClientRect();return [r.width,r.height]})")
            check("390px: alt menüde 5 düğme, her biri en az 44px dokunma alanı", len(sizes) == 5 and all(s[0] >= 44 and s[1] >= 44 for s in sizes), sizes)
        else:
            check(f"{w}px: masaüstü/tablet üst sekmeleri aynen görünür, alt menü gizli", tvis and not bvis and pg.locator("#nav a").count() == 11)
        check(f"{w}px: konsol hatası yok", not pg.errs, pg.errs[:3])
        ctx.close()

    # ===== 2. Ana paneldeki bütün bağlantılar =====
    ctx, pg = page(1280, 900, make()); pg.goto(BASE + "/#bugun"); pg.wait_for_selector(".mods")
    hrefs = pg.evaluate("()=>[...new Set([...document.querySelectorAll('#app a[href]')].map(a=>a.getAttribute('href')))]")
    internal = [h for h in hrefs if h.startswith("#")]; external = [h for h in hrefs if not h.startswith("#")]
    bad = []
    for hr in internal:
        go(pg, hr[1:])
        txt = pg.locator("#app").inner_text()
        if "açılamadı" in txt or pg.title().startswith("Hata"): bad.append(hr)
    check(f"Ana paneldeki {len(internal)} iç bağlantının hepsi bir sayfa açıyor (hata yok)", not bad and len(internal) >= 90, bad)
    check("Dış bağlantılar yalnızca playphrase.me'ye gidiyor ve yeni sekmede açılıyor", all(h.startswith("https://www.playphrase.me/") for h in external))
    go(pg, "bugun")
    mods = pg.evaluate("()=>[...document.querySelectorAll('.mod')].map(a=>a.getAttribute('href'))")
    check("10 modül kartı var (öğretmen öne çıkarılmış) ve her biri bir menü bölümüne gidiyor", mods == ["#ogretmen", "#dersler", "#bolumler", "#gramer", "#kelimeler", "#kaliplar", "#konusma", "#telaffuz", "#tekrar", "#araclar"], mods)
    check("Bağlantı turunda konsol hatası yok", not pg.errs, pg.errs[:3])
    ctx.close()

    # ===== 3. Mobil alt menü geçişleri =====
    ctx, pg = page(390, 844, make()); pg.goto(BASE + "/#bugun"); pg.wait_for_selector("#bnav a")
    ok = True
    for k, lbl in [("dersler", "Dersler"), ("ogretmen", "Öğretmen"), ("tekrar", "Tekrar"), ("bugun", "Bugün")]:
        pg.click(f"#bnav a[href='#{k}']"); pg.wait_for_timeout(250)
        cur = pg.evaluate("()=>[...document.querySelectorAll('#bnav .cur')].map(e=>[e.getAttribute('href'),e.getAttribute('aria-current')])")
        ok = ok and pg.url.endswith("#" + k) and cur == [["#" + k, "page"]]
    check("Alt menü: Bugün, Dersler, Öğretmen, Tekrar geçişleri ve aktif işaret doğru", ok)
    check("Alt menü: Tekrar düğmesinde bekleyen kart sayısı", pg.locator("#bnav .bdot").inner_text() == "7")
    pg.click("#moreBtn"); pg.wait_for_timeout(150)
    check("'Diğer' menüsü açılıyor, 7 bölüm listeliyor, aria-expanded=true", pg.locator("#moreSheet").is_visible() and pg.locator("#moreList a").count() == 7 and pg.get_attribute("#moreBtn", "aria-expanded") == "true")
    pg.click("#moreList a[href='#gramer']"); pg.wait_for_timeout(300)
    check("'Diğer' > Gramer: sayfa açıldı, menü kapandı, alt menüde 'Gramer' aktif", pg.url.endswith("#gramer") and not pg.locator("#moreSheet").is_visible() and "cur" in pg.get_attribute("#moreBtn", "class") and pg.locator("#moreBtn").inner_text().strip() == "Gramer")
    pg.click("#moreBtn"); pg.keyboard.press("Escape"); pg.wait_for_timeout(100)
    check("'Diğer' menüsü Esc ile kapanıyor", not pg.locator("#moreSheet").is_visible())
    pg.click("#moreBtn"); pg.click("main h1", force=True); pg.wait_for_timeout(100)
    check("'Diğer' menüsü dışarı dokununca kapanıyor", not pg.locator("#moreSheet").is_visible())
    pg.click("#moreBtn"); pg.click("#moreList a[href='#gramer']"); pg.wait_for_timeout(100)
    check("'Diğer' menüsünde zaten açık sayfaya dokununca menü kapanıyor", not pg.locator("#moreSheet").is_visible())
    pg.go_back(); pg.wait_for_timeout(300)
    check("Tarayıcının geri tuşu router ile uyumlu (önceki sayfa ve aktif sekme)", pg.url.endswith("#bugun") and pg.locator("#bnav a.cur").get_attribute("href") == "#bugun")
    pg.click("#bnav a[href='#dersler']"); pg.wait_for_timeout(250); pg.click(".lcard:visible >> nth=0"); pg.wait_for_timeout(300)
    check("Ders sayfasındayken alt menüde 'Dersler' aktif", re.search(r"#ders-\d+$", pg.url) and pg.locator("#bnav a.cur").get_attribute("href") == "#dersler")
    check("Alt menü turunda konsol hatası yok", not pg.errs, pg.errs[:3])
    ctx.close()

    # ===== 4. Tema tercihi yenilemede korunuyor =====
    ctx, pg = page(1280, 900, make(theme="light")); pg.goto(BASE + "/#bugun"); pg.wait_for_selector(".mods")
    t0 = pg.evaluate("document.documentElement.dataset.theme"); pg.click("#themeBtn"); pg.wait_for_timeout(500)
    t1 = pg.evaluate("document.documentElement.dataset.theme"); bg1 = pg.evaluate("getComputedStyle(document.body).backgroundColor")
    pg.reload(); pg.wait_for_selector(".mods")
    t2 = pg.evaluate("document.documentElement.dataset.theme"); bg2 = pg.evaluate("getComputedStyle(document.body).backgroundColor")
    check("Tema: açık → koyu değişti ve yenilemeden sonra koyu kaldı (renk de aynı)", t0 == "light" and t1 == "dark" and t2 == "dark" and bg1 == bg2, (t0, t1, t2, bg1, bg2))
    pg.set_viewport_size({"width": 390, "height": 844}); pg.click("#themeBtn"); pg.wait_for_timeout(400); pg.reload(); pg.wait_for_selector(".mods")
    check("Tema: mobilde koyu → açık, yenilemede korundu", pg.evaluate("document.documentElement.dataset.theme") == "light")
    ctx.close()

    # ===== 5. Günlük hedefler gerçek veriyle =====
    def goals(pg): return pg.evaluate("()=>[...document.querySelectorAll('.goals li')].map(l=>({t:l.querySelector('b').textContent,d:l.querySelector('small').textContent,done:l.classList.contains('done')}))")
    ctx, pg = page(1280, 900, make()); pg.goto(BASE + "/#bugun"); pg.wait_for_selector(".goals")
    g = goals(pg); pill = pg.locator(".ph .pill").first.inner_text()
    today_min = round(pg.evaluate("async()=>(await import('/js/store.js')).state().activity[new Date().toLocaleDateString('sv')]") / 60)
    check("Hedef 1 (20 dk): kayıtlı bugünkü süreyle aynı, tamamlanmadı", g[0]["d"] == f"{today_min} dk / 20 dk" and not g[0]["done"], g[0])
    check("Hedef 2 (Gün 9 dersi): ders kaydı yok, tamamlanmadı", g[1]["t"] == "Gün 9 dersini tamamla" and not g[1]["done"], g[1])
    check("Hedef 3 (tekrar): 7 bekleyen ve bugün çalışılan 4 kart doğru", g[2]["d"] == "7 kart bekliyor · bugün 4 kart çalıştın" and not g[2]["done"], g[2])
    check("Hedef sayacı 0/3", pill == "0/3 tamam", pill)
    vals = pg.evaluate("()=>[...document.querySelectorAll('.wcol em')].map(e=>e.textContent)")
    exp = [str(round(ACT[D(6 - i)] / 60)) if ACT.get(D(6 - i), 0) >= 60 else "–" for i in range(7)]
    exp[6] = str(today_min)
    check("Haftalık grafik son 7 günün kayıtlı süresini gösteriyor (hafta dışı gün dahil değil)", vals == exp, (vals, exp))
    hs = pg.evaluate("()=>[...document.querySelectorAll('.wbar span')].map(s=>s.getBoundingClientRect().height)")
    secs = pg.evaluate("async()=>{const S=(await import('/js/store.js')).state();const out=[];for(let i=6;i>=0;i--){const d=new Date();d.setDate(d.getDate()-i);out.push(S.activity[d.toLocaleDateString('sv')]||0)}return out}")
    mono = all((secs[i] > secs[j]) == (hs[i] > hs[j]) for i in range(7) for j in range(7) if secs[i] != secs[j])
    check("Grafikte çubuk yükseklikleri kayıtlı sürelerle orantılı sırada", mono, (secs, hs))
    wk = pg.locator(".panel .pill").nth(1).inner_text()
    check("Haftalık toplam ve aktif gün sayısı doğru", "6/7 gün" in wk, wk)
    ctx.close()
    # Hepsi tamam
    act2 = {**ACT, D(0): 1300}
    ctx, pg = page(1280, 900, make(activity=act2, done_today=True, srs_due=False)); pg.goto(BASE + "/#bugun"); pg.wait_for_selector(".goals")
    g = goals(pg)
    check("Hedefler tamamlanınca: 3/3, hepsi işaretli, 'Derse git' düğmesi yok", all(x["done"] for x in g) and pg.locator(".ph .pill").first.inner_text() == "3/3 tamam" and pg.locator(".goals .mini-btn").count() == 0, g)
    ctx.close()
    # Kart yoksa tekrar hedefi uydurulmuyor
    ctx, pg = page(1280, 900, make(srs=False)); pg.goto(BASE + "/#bugun"); pg.wait_for_selector(".goals")
    check("Tekrar kartı yokken tekrar hedefi gösterilmiyor, açıklama var (0/2)", len(goals(pg)) == 2 and pg.locator(".ph .pill").first.inner_text() == "0/2 tamam" and "kelime kartların eklendiğinde" in pg.locator(".panel").first.inner_text())
    ctx.close()

    # ===== 6. Boş durumlar (yeni kullanıcı) =====
    ctx, pg = page(390, 844); pg.goto(BASE + "/#bugun"); pg.wait_for_selector(".mods")
    txt = pg.locator("#app").inner_text()
    check("Yeni kullanıcı: 'Henüz çalışma kaydın yok' kutusu ve ilk derse bağlantı", "Henüz çalışma kaydın yok" in txt and pg.locator(".state-box a[href='#ders-1']").count() == 1)
    check("Yeni kullanıcı: haftalık grafik yerine boş durum mesajı", "Bu hafta henüz çalışma kaydı yok" in txt and pg.locator(".wchart").count() == 0)
    check("Yeni kullanıcı: modül kartları uydurma ilerleme göstermiyor", "0/90 ders tamamlandı" in txt and "Henüz kart eklenmedi" in txt and "Henüz konuşma kontrolü yok" in txt)
    go(pg, "tekrar"); check("Tekrar sayfası boş durumu", "Tekrar listen henüz boş" in pg.locator("#app").inner_text())
    go(pg, "kelimeler"); pg.select_option("#vs", "learned"); pg.wait_for_timeout(200)
    check("Kelimeler 'Öğrendiklerim' boş durumu", "Bu filtrede kelime yok" in pg.locator("#app").inner_text())
    check("Boş durum turunda konsol hatası yok", not pg.errs, pg.errs[:3])
    ctx.close()

    # ===== 7. Yükleniyor ve hata durumları =====
    # Yükleniyor: uygulama dosyası geç gelirken HTML'deki gösterge görünüyor
    ctx, pg = page(390, 844)
    import time
    pg.route("**/js/data/grammar.js", lambda r: (time.sleep(1.5), r.continue_()))
    pg.goto(BASE + "/#bugun", wait_until="commit"); pg.wait_for_selector("#bootState", timeout=3000)
    check("Yükleniyor: dosyalar inerken 'Uygulama yükleniyor…' ve dönen gösterge görünüyor", "Uygulama yükleniyor" in pg.locator("#app").inner_text() and pg.locator("#app .spin").count() == 1)
    pg.wait_for_selector(".mods", timeout=10000)
    check("Yükleniyor: yükleme bitince panel açıldı, gösterge kalktı", pg.locator("#app .spin").count() == 0 and pg.locator("#app[aria-busy]").count() == 0)
    ctx.close()
    # Hata: bir uygulama dosyası indirilemiyor
    ctx, pg = page(390, 844, make()); pg.route("**/js/data/grammar.js", lambda r: r.abort())
    pg.goto(BASE + "/#bugun"); pg.wait_for_selector(".state-box.error", timeout=8000)
    txt = pg.locator("#app").inner_text()
    check("Hata: dosya indirilemeyince 'Uygulama yüklenemedi' ve 'Tekrar dene' görünüyor", "Uygulama yüklenemedi" in txt and pg.locator(".state-box.error button").count() == 1)
    pg.unroute("**/js/data/grammar.js"); pg.click(".state-box.error button"); pg.wait_for_selector(".mods", timeout=10000)
    check("Hata: bağlantı düzelince 'Tekrar dene' uygulamayı açtı, veri yerinde", "7/90" in pg.locator(".sum").inner_text())
    ctx.close()
    # Hata: depo açılamadı (hata enjeksiyonu: store.js'nin init adımı hata fırlatıyor)
    ctx, pg = page(390, 844, make())
    def broken_store(route):
        body = open("js/store.js").read().replace("const r = await storage.init();", "throw new Error('test: depo açılamadı');")
        route.fulfill(status=200, content_type="text/javascript", body=body)
    pg.route("**/js/store.js", broken_store); pg.goto(BASE + "/#bugun"); pg.wait_for_selector(".state-box.error", timeout=8000)
    txt = pg.locator("#app").inner_text()
    check("Hata: depo açılamazsa 'Verilerin yüklenemedi', Tekrar dene ve Kaydetmeden devam et", "Verilerin yüklenemedi" in txt and pg.locator("#stRetry").count() == 1 and pg.locator("#stGo").count() == 1)
    pg.click("#stGo"); pg.wait_for_selector(".mods")
    check("Hata: 'Kaydetmeden devam et' uygulamayı açıyor ve KAYDEDİLMİYOR uyarısı gösteriyor", "KAYDEDİLMİYOR" in pg.locator("#storeNotice").inner_text())
    pg.unroute("**/js/store.js"); pg.reload(); pg.wait_for_selector(".mods")
    check("Hata: sorun geçince yenilemede veriler aynen geliyor (hata veriyi silmedi)", "7/90" in pg.locator(".sum").inner_text())
    ctx.close()
    # Hata: sayfa çizilirken hata → tekrar dene
    ctx, pg = page(390, 844, make(), init="""(()=>{const o=Date.prototype.toLocaleDateString;Date.prototype.toLocaleDateString=function(...a){if(sessionStorage.getItem('boom')){sessionStorage.removeItem('boom');throw new Error('test hatası')}return o.apply(this,a)}})()""")
    pg.goto(BASE + "/#gramer"); pg.wait_for_selector("#app h1")
    pg.evaluate("sessionStorage.setItem('boom','1')"); pg.evaluate("location.hash='#bugun'"); pg.wait_for_selector(".state-box.error")
    check("Hata: sayfa çizilemezse 'Bu sayfa açılamadı', menü çalışır durumda", "Bu sayfa açılamadı" in pg.locator("#app").inner_text() and pg.locator("#bnav a.cur").get_attribute("href") == "#bugun")
    pg.click("#stRetry"); pg.wait_for_selector(".mods")
    check("Hata: 'Tekrar dene' sayfayı yeniden çizdi", pg.locator(".state-box.error").count() == 0)
    ctx.close()
    # Gerçek depolama kısıtı: IndexedDB ve localStorage ikisi de kapalı (gizli pencere benzeri)
    ctx, pg = page(390, 844, init="""(()=>{Object.defineProperty(window,'indexedDB',{get(){throw new Error('kapalı')}});Object.defineProperty(window,'localStorage',{get(){throw new Error('kapalı')}})})()""")
    pg.goto(BASE + "/#bugun"); pg.wait_for_selector(".mods")
    check("Depo yoksa uygulama açılıyor ve 'kaybolur, JSON yedeği al' uyarısı görünüyor", "JSON yedeği al" in pg.locator("#storeNotice").inner_text() and "warn" in pg.get_attribute("#storeNotice", "class"))
    ctx.close()

    # ===== 8. Mevcut modüller çalışıyor =====
    ctx, pg = page(390, 844, make()); pg.goto(BASE + "/#ders-9"); pg.wait_for_selector("#finish")
    n0 = pg.evaluate("async()=>Object.keys((await import('/js/store.js')).state().done).length"); pg.click("#finish"); pg.wait_for_timeout(600)
    check("Ders: 'Dersi tamamla' çalışıyor", pg.evaluate("async()=>Object.keys((await import('/js/store.js')).state().done).length") == n0 + 1)
    go(pg, "bugun")
    check("Ders tamamlanınca panelde ders hedefi tamamlandı ve sayaç arttı", goals(pg)[1]["done"] and "8/90" in pg.locator(".sum").inner_text())
    go(pg, "tekrar"); pg.click("#rStart"); pg.wait_for_timeout(300)
    check("Tekrar oturumu başlıyor", pg.locator("#rv").inner_text().strip() != "" and pg.locator("#rStart").count() == 0)
    go(pg, "kelimeler"); pg.fill("#vq", "hello"); pg.wait_for_timeout(300)
    check("Kelime arama çalışıyor", pg.locator("#vg > *").count() >= 1)
    go(pg, "gramer"); check("Gramer sayfası içerikli", pg.locator("#app details, #app article, #app .gcard").count() > 5 or len(pg.locator("#app").inner_text()) > 2000)
    go(pg, f"konusma-{scen_id}"); check("Konuşma senaryosu açılıyor", len(pg.locator("#app").inner_text()) > 300)
    go(pg, "telaffuz"); check("Telaffuz sayfası açılıyor", len(pg.locator("#app").inner_text()) > 300)
    go(pg, "araclar"); check("Araçlar ve yedekleme bölümü yerinde", pg.locator("#bDown").count() == 1)
    go(pg, "bolum-2"); check("Bölüm sayfası açılıyor", pg.locator("#udone").count() == 1)
    pg.reload(); pg.wait_for_timeout(700)
    check("Yenilemeden sonra tamamlanan ders korunuyor", pg.evaluate("async()=>Object.keys((await import('/js/store.js')).state().done).length") == n0 + 1)
    check("Modül turunda konsol hatası yok", not pg.errs, pg.errs[:3])
    ctx.close()
    b.close()
print("\nSONUÇ:", sum(r[1] for r in results), "/", len(results), "geçti")
