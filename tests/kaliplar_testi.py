# Kalıplar sekmesi testleri
# Çalıştırma: proje klasöründe "python3 -m http.server 8765", sonra "BR=chromium python3 tests/kaliplar_testi.py" (BR: chromium | webkit | firefox)
import os
from playwright.sync_api import sync_playwright
BASE = "http://localhost:8765"
results = []
def check(name, cond, detail=""):
    results.append((name, bool(cond))); print(("PASS " if cond else "FAIL ") + name, "" if cond else detail)
STATE = "async()=>JSON.parse(JSON.stringify((await import('/js/store.js')).state()))"
with sync_playwright() as p:
    b = getattr(p, os.environ.get("BR", "chromium")).launch()
    ctx = b.new_context(viewport={"width": 1280, "height": 900}); pg = ctx.new_page(); errs = []
    pg.on("pageerror", lambda e: errs.append(str(e))); pg.on("console", lambda m: errs.append(m.text) if m.type == "error" else None)
    pg.goto(BASE + "/#bugun"); pg.wait_for_selector(".mods")
    data = pg.evaluate("async()=>(await import('/js/data/patterns.js')).default.map(c=>({id:c.id,n:c.items.length,bad:c.items.filter(i=>!(i[0]&&i[1]&&i[2])).length}))")
    total = sum(c["n"] for c in data)
    check("Veri: 25 konu, her kalıpta İngilizce, okunuş ve Türkçe var", len(data) == 25 and total > 500 and all(c["bad"] == 0 for c in data), (len(data), total))
    navt = pg.evaluate("[...document.querySelectorAll('#nav a')].map(a=>a.textContent.trim())")
    check("Menüde 'Kalıplar' sekmesi Kelimeler'den hemen sonra", "Kelimeler" in navt and navt[navt.index("Kelimeler") + 1] == "Kalıplar", navt)
    check("Ana panelde Kalıplar modül kartı", pg.locator(".mod[href='#kaliplar']").count() == 1 and str(total) in pg.locator(".mod[href='#kaliplar']").inner_text())
    pg.click("#nav a[href='#kaliplar']"); pg.wait_for_selector(".kp")
    check("Sayfa açılıyor, bütün kalıplar ve 25 konu başlığı listeleniyor", pg.locator(".kp").count() == total and pg.locator(".kcat").count() == 25 and pg.locator("#nav a.cur").inner_text().strip() == "Kalıplar")
    pg.click("#kc [data-cat='restoran']"); pg.wait_for_timeout(150)
    n_rest = [c["n"] for c in data if c["id"] == "restoran"][0]
    check("Konu filtresi: Restoranda seçilince yalnız o konu", pg.locator(".kcat").count() == 1 and pg.locator(".kp").count() == n_rest and pg.url.endswith("#kaliplar-restoran"))
    pg.click("#kc [data-cat='']"); pg.fill("#kq", "hesap"); pg.wait_for_timeout(150)
    txt = pg.locator("#kl").inner_text()
    check("Arama Türkçe karşılıkta çalışıyor ('hesap')", pg.locator(".kp").count() >= 3 and "The bill, please." in txt)
    pg.fill("#kq", "CHECK"); pg.wait_for_timeout(150)
    check("Arama büyük/küçük harf duyarsız ('CHECK')", "Can I have the check?" in pg.locator("#kl").inner_text())
    pg.fill("#kq", "zzzqqq"); pg.wait_for_timeout(150)
    check("Sonuç yoksa boş durum mesajı", "eşleşen kalıp yok" in pg.locator("#kl").inner_text() and pg.locator(".kp").count() == 0)
    pg.fill("#kq", ""); pg.select_option("#kr", "k"); pg.wait_for_timeout(150)
    check("Üslup filtresi: 'Kaba' yalnız kaba işaretlileri gösteriyor", pg.locator(".kp").count() > 5 and pg.locator(".kp").count() == pg.locator(".kp.rude").count())
    pg.select_option("#kr", ""); pg.click("[data-hide='tr']"); pg.wait_for_timeout(150)
    first = pg.locator(".kp").first
    vis = lambda: first.locator(".t").evaluate("e=>getComputedStyle(e).visibility")
    v1 = vis(); first.locator("[data-show]").click(); v2 = vis()
    check("Kendini sına: Türkçe gizlenip 'Göster' ile açılıyor", v1 == "hidden" and v2 == "visible")
    pg.click("[data-hide='none']"); pg.wait_for_timeout(100)
    first = pg.locator(".kp").first; en = first.locator(".en").inner_text()
    first.locator("[data-k]").click(); pg.wait_for_timeout(500)
    st = pg.evaluate(STATE)
    check("'+ Tekrar' kalıbı tekrar listesine ekliyor (bugün sorulacak)", st["srs"].get("K:tanisma-0", {}).get("en") == en and st["srs"]["K:tanisma-0"]["due"] <= pg.evaluate("new Date().toLocaleDateString('sv')") and "Tekrar listesinde" in first.locator("[data-k]").inner_text())
    first.locator("[data-fav]").click(); pg.wait_for_timeout(400)
    check("'Deftere' kalıbı kalıp defterine ekliyor", pg.evaluate(STATE)["fav"][0][0] == en)
    pg.reload(); pg.wait_for_selector(".kp"); pg.wait_for_timeout(300)
    check("Yenilemeden sonra kalıp tekrar listesinde kalıyor", "Tekrar listesinde" in pg.locator(".kp").first.locator("[data-k]").inner_text() and "1 kalıp tekrar listende" in pg.locator("#app").inner_text())
    pg.goto(BASE + "/#tekrar"); pg.wait_for_selector("#rStart"); pg.click("#rStart"); pg.wait_for_timeout(300)
    check("Kalıp tekrar oturumunda soruluyor", en in pg.locator("#rv").inner_text() or "What" in pg.locator("#rv").inner_text())
    pg.goto(BASE + "/#bugun"); pg.wait_for_selector(".mods")
    check("Ana panel kartı tekrar listesindeki kalıp sayısını gösteriyor", "1 kalıp tekrar listende" in pg.locator(".mod[href='#kaliplar']").inner_text())
    check("Konsol hatası yok", not errs, errs[:3])
    for w in (390, 768):
        pg.set_viewport_size({"width": w, "height": 844}); pg.goto(BASE + "/#kaliplar"); pg.wait_for_selector(".kp")
        ov = pg.evaluate("()=>[...document.querySelectorAll('.kp')].filter(e=>e.scrollWidth>e.clientWidth+1).length")
        check(f"{w}px: yatay taşma yok, kartların içi taşmıyor", pg.evaluate("document.documentElement.scrollWidth") <= w and ov == 0)
    pg.set_viewport_size({"width": 390, "height": 844}); pg.goto(BASE + "/#kaliplar-sert"); pg.wait_for_selector(".kp"); pg.wait_for_timeout(200)
    check("390px: bağlantıyla açılan konu seçili ve görünür", pg.locator("#kc .chip.on").inner_text().startswith("Sert") and pg.locator("#kc .chip.on").is_visible() and pg.evaluate("()=>{const c=document.querySelector('#kc .chip.on').getBoundingClientRect();return c.left>=0&&c.right<=innerWidth}"))
    ctx.close(); b.close()
print("\nSONUÇ:", sum(r[1] for r in results), "/", len(results), "geçti")
