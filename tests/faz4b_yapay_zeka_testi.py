# Yapay zekâ öğretmen uçtan uca testleri.
# Tarayıcı → (CSP) → https://*.workers.dev isteği → Playwright yönlendirmesi → GERÇEK worker kodu (tests/worker_yerel_sunucu.mjs)
# → sahte Anthropic. Gerçek Anthropic API'si bu testte ÇAĞRILMAZ (anahtar yok); o kısım kurulumdan sonra elle denenmelidir.
# Çalıştırma: proje klasöründe "python3 -m http.server 8765" ve "node tests/worker_yerel_sunucu.mjs", sonra
#   BR=chromium python3 tests/faz4b_yapay_zeka_testi.py
import json, os, re, glob, urllib.request, datetime
from playwright.sync_api import sync_playwright
BASE = "http://localhost:8765"
EP = "https://ogretmen-test.workers.dev"
results = []
def check(name, cond, detail=""):
    results.append((name, bool(cond))); print(("PASS " if cond else "FAIL ") + name, "" if cond else detail)
T = datetime.date.today(); D = lambda n: str(T - datetime.timedelta(days=n))
LEGACY = {"v": 2, "start": D(8), "done": {str(d): D(9 - d) for d in range(1, 8)}, "tests": {"1": {"pct": 89, "best": 89, "n": 9, "date": D(0)}},
          "srs": {f"L1-{i}": {"en": w, "tr": "k", "ok": "o", "src": "Gün 1", "l": 2, "due": D(-3), "good": 1, "bad": 0, "last": ""} for i, w in enumerate(["market", "engineer"])},
          "fav": [["Hold on", "Bekle"]], "units": {}, "activity": {D(0): 600}, "quizBest": 0, "speak": {"n": 0, "sum": 0, "scored": 0, "issues": 0},
          "settings": {"theme": "light", "rate": 0.9, "voice": ""}, "last": {"route": "bugun"}}
FAKE_SR = """(()=>{window.__say=[];class F{start(){const me=this;setTimeout(()=>{me.onstart&&me.onstart();const t=window.__say.shift()||'';setTimeout(()=>{if(t){const fin=[{transcript:t}];fin.isFinal=true;fin[Symbol.iterator]=Array.prototype[Symbol.iterator];me.onresult&&me.onresult({resultIndex:0,results:{0:fin,length:1}})}me.onend&&me.onend()},40)},20)}stop(){}abort(){this.onend&&this.onend()}}
window.SpeechRecognition=F;window.webkitSpeechRecognition=F})()"""
FAKE_TTS = """(()=>{window.__spoken=[];Object.defineProperty(window,'speechSynthesis',{value:{speaking:false,speak(u){window.__spoken.push(u.text);setTimeout(()=>u.onend&&u.onend(),20)},cancel(){},getVoices(){return[]},onvoiceschanged:null},configurable:true})})()"""
PORTS = {"ogretmen-test": 8787, "anahtarsiz-test": 8789}
calls = lambda: json.load(urllib.request.urlopen("http://localhost:8787/__calls"))
STATE = "async()=>JSON.parse(JSON.stringify((await import('/js/store.js')).state()))"

with sync_playwright() as p:
    b = getattr(p, os.environ.get("BR", "chromium")).launch()
    def page(endpoint=EP, w=1280, h=900, down=False):
        ctx = b.new_context(viewport={"width": w, "height": h}); pg = ctx.new_page(); pg.errs = []; pg.down = down; pg.reqs = []
        pg.on("pageerror", lambda e: pg.errs.append("pageerror: " + str(e)))
        pg.on("console", lambda m: pg.errs.append(m.text) if m.type == "error" and "Failed to load resource" not in m.text else None)
        pg.add_init_script(FAKE_SR); pg.add_init_script(FAKE_TTS)
        def fwd(route):
            u = route.request.url; host = u.split("//")[1].split(".")[0]; pg.reqs.append(u)
            if pg.down: return route.abort()
            r = route.fetch(url=f"http://localhost:{PORTS[host]}" + u.split(".workers.dev")[1])
            route.fulfill(response=r)
        ctx.route("https://*.workers.dev/**", fwd)
        pg.goto(BASE + "/css/style.css")
        pg.evaluate("([d,e])=>{localStorage.clear();localStorage.setItem('ing90v2',JSON.stringify(d));if(e)localStorage.setItem('ing90.ai',JSON.stringify({url:e}))}", [LEGACY, endpoint])
        return ctx, pg
    st = lambda pg: pg.locator("#tch").get_attribute("data-st")
    def wait_ready(pg): pg.wait_for_function("()=>['idle','done','error'].includes(document.querySelector('#tch').dataset.st)", timeout=10000); pg.wait_for_timeout(60)
    def talk(pg, s): pg.evaluate("s=>window.__say.push(s)", s); pg.click("#tMic"); pg.wait_for_function("()=>!window.__say.length"); wait_ready(pg)
    def typed(pg, s): pg.fill("#tType input", s); pg.click("#tType button"); wait_ready(pg)
    lastT = lambda pg: pg.locator(".tm.t").last.inner_text()

    # ===== 1. Bağlantı yokken: dürüst durum, kural tabanlı çalışıyor =====
    ctx, pg = page(endpoint=None); pg.goto(BASE + "/#ogretmen"); pg.wait_for_selector("#tAi")
    check("Bağlantı yok: 'Bağlı değil' ve kural tabanlı çalıştığı yazıyor", pg.locator("#tAiState").inner_text() == "Bağlı değil" and "kural tabanlı" in pg.locator("#tAiText").inner_text())
    check("Bağlantı yok: hiçbir workers.dev isteği yapılmadı", not pg.reqs)
    pg.goto(BASE + "/#ogretmen-serbest"); pg.wait_for_selector("#tStart")
    pg.click("#tStart"); wait_ready(pg)
    check("Serbest sohbet bağlantı yokken API'siz çalışıyor: konu soruyor", "What would you like to talk about?" in lastT(pg))
    typed(pg, "food")
    check("Serbest sohbet API'siz: seçilen konunun sorusu geldi", "Let's talk about food" in lastT(pg) and "favourite food" in lastT(pg) and not pg.reqs)
    # Adres ayarı (isteğe bağlı bölüm, kapalı)
    pg.goto(BASE + "/#ogretmen"); pg.wait_for_selector("#tAiForm", state="attached")
    check("Yapay zekâ ayarı isteğe bağlı ve kapalı bölümde", not pg.locator("#tAiSet").evaluate("e=>e.open") and "İsteğe bağlı" in pg.locator("#tAi").inner_text())
    pg.evaluate("document.querySelector('#tAiSet').open=true")
    pg.fill("#tAiForm input", "http://kotu-adres.com"); pg.click("#tAiForm button"); pg.wait_for_timeout(200)
    check("Ayar: https olmayan adres kabul edilmiyor", pg.evaluate("localStorage.getItem('ing90.ai')") is None)
    pg.fill("#tAiForm input", EP + "/"); pg.click("#tAiForm button")
    pg.wait_for_selector("#tAiState"); pg.wait_for_function("()=>document.querySelector('#tAiState')?.textContent==='Bağlı'", timeout=8000)
    check("Ayar: adres kaydedildi, bağlantı testi 'Bağlı' ve modeli gösteriyor", "claude-haiku-5-5" in pg.locator("#tAiText").inner_text() and json.loads(pg.evaluate("localStorage.getItem('ing90.ai')"))["url"] == EP)
    check("CSP: *.workers.dev isteğine izin verildi (istek gerçekten yapıldı)", any("/health" in r for r in pg.reqs))
    ctx.close()

    # ===== 2. Yapay zekâ ile konuşma (uçtan uca) =====
    ctx, pg = page(); before = pg.evaluate("()=>localStorage.getItem('ing90v2')")
    pg.goto(BASE + "/#ogretmen-tanisma"); pg.wait_for_selector("#tStart"); pg.click("#tStart"); wait_ready(pg)
    check("Yapay zekâ modu: 'Yapay zekâ öğretmen (Claude)' etiketi", pg.locator("#tMode").inner_text() == "Yapay zekâ öğretmen (Claude)")
    check("Açılış cevabı yapay zekâdan geldi ve seslendirildi", "I'm Emma" in lastT(pg) and pg.evaluate("window.__spoken.at(-1)") == "Hi! I'm Emma. What's your name?")
    c0 = calls()[-1]["body"]
    check("Worker'a giden istek: ilk mesaj [START], talimat senaryo + seviye içeriyor", c0["messages"] == [{"role": "user", "content": "[START]"}] and "You are Emma" in c0["system"] and "beginner" in c0["system"])
    check("Anahtar yalnızca Worker'dan Anthropic'e gidiyor (tarayıcıda yok)", calls()[-1]["key"] == "yerel-test-anahtari" and "yerel-test-anahtari" not in pg.content())
    talk(pg, "I go to market yesterday")
    t = lastT(pg)
    check("Konuşma tanıma → yapay zekâ: doğal düzeltme cevabı ve sonraki soru", "you went to the market yesterday" in t and "What did you buy?" in t)
    check("Düzeltme kutusu: söylenen → doğrusu + Türkçe açıklama", "I went to the market yesterday." in t and "geçmiş zaman" in t)
    check("Önerilen cevap ve dinleme düğmesi gösteriliyor", "Şöyle cevap verebilirsin" in t and "I bought some apples." in t)
    c1 = calls()[-1]["body"]
    check("Konuşma geçmişi gönderiliyor (öğrenci/öğretmen sırayla)", [m["role"] for m in c1["messages"]] == ["user", "assistant", "user"] and c1["messages"][2]["content"] == "I go to market yesterday")
    check("Programdan bağlam gönderiliyor (öğrenilen kelimeler talimatta)", "market" in c1["system"] and "engineer" in c1["system"])
    pg.click("#tHelp"); wait_ready(pg)
    check("Anlamadım: Türkçe açıklama görünür", "Adını soruyor" in lastT(pg))
    typed(pg, "Ben futbolu çok seviyorum")
    check("Türkçe cevap: İngilizce denemeye yönlendirme", "Let's try in English" in lastT(pg))
    typed(pg, "ok bye")
    pg.wait_for_selector(".tsum", timeout=8000)
    sm = pg.locator(".tsum").inner_text()
    tiles = dict(pg.evaluate("[...document.querySelectorAll('.rt')].map(t=>[t.querySelector('span').textContent,t.querySelector('b').textContent])"))
    check("Öğretmen konuşmayı bitirince rapor: yapay zekâ modu, 3 İngilizce cevap (biri Türkçeydi), düzeltme", "yapay zekâ öğretmen" in sm and tiles.get("İngilizce cevap") == "3" and tiles.get("Düzeltme") == "1" and "I went to the market yesterday." in sm, tiles)
    S = pg.evaluate(STATE); h = [x for x in S["history"] if x.get("type") == "teacher"]
    check("İlerleme: pratik 'ai' modunda kaydedildi, düzeltme mistakes'e yazıldı", len(h) == 1 and h[0]["mode"] == "ai" and h[0]["answered"] == 4 and any(m.get("corrected") == "I went to the market yesterday." for m in S["mistakes"]))
    check("Mevcut ilerleme korunuyor (dersler, testler, kartlar, defter, eski kopya)", sorted(S["done"]) == sorted(LEGACY["done"]) and S["tests"] == LEGACY["tests"] and set(LEGACY["srs"]) <= set(S["srs"]) and S["fav"] == LEGACY["fav"] and pg.evaluate("()=>localStorage.getItem('ing90v2')") == before)
    pg.reload(); pg.wait_for_timeout(700)
    check("Yenilemeden sonra yapay zekâ pratiği kayıtlı", any(x.get("mode") == "ai" for x in pg.evaluate(STATE)["history"]))
    check("Uçtan uca turda konsol hatası yok", not pg.errs, pg.errs[:3])
    ctx.close()

    # ===== 3. Hatalar ve geri dönüş =====
    ctx, pg = page(); pg.goto(BASE + "/#ogretmen-restoran"); pg.wait_for_selector("#tStart"); pg.click("#tStart"); wait_ready(pg)
    pg.down = True; typed(pg, "A table for two please")
    check("Bağlantı koptu: anlaşılır hata, 'Tekrar dene' ve 'Kural tabanlı devam et'", st(pg) == "error" and "Yapay zekâ cevap veremedi" in pg.locator("#tErr").inner_text() and pg.locator("#tRetry").is_visible() and pg.locator("#tToRule").is_visible())
    check("Hata sonrası cevaplanmamış mesaj konuşmadan kaldırıldı", pg.locator(".tm.u").count() == 0)
    pg.down = False; pg.click("#tRetry"); wait_ready(pg)
    check("Tekrar dene: aynı mesaj gönderildi, cevap geldi", "A table for two please" in pg.locator(".tm.u").last.inner_text() and "I understand" in lastT(pg) and pg.locator("#tErr").is_hidden())
    pg.down = True; typed(pg, "water please"); pg.click("#tToRule"); wait_ready(pg)
    check("Kural tabanlıya geçiş: mod etiketi değişti, senaryo sorusu geldi", pg.locator("#tMode").inner_text() == "Kural tabanlı öğretmen" and "reservation" in lastT(pg))
    typed(pg, "No I don't"); check("Kural tabanlı devam ediyor", "How many people?" in lastT(pg))
    ctx.close()
    ctx, pg = page(down=True); pg.goto(BASE + "/#ogretmen-is"); pg.wait_for_selector("#tStart"); pg.click("#tStart"); wait_ready(pg)
    check("Başlangıçta bağlanamazsa: açıklama + kural tabanlı öğretmenle başlıyor", "bağlanılamadı" in pg.locator("#tErr").inner_text() and pg.locator("#tMode").inner_text() == "Kural tabanlı öğretmen" and "weekend" in lastT(pg))
    ctx.close()
    ctx, pg = page(endpoint="https://anahtarsiz-test.workers.dev"); pg.goto(BASE + "/#ogretmen"); pg.wait_for_selector("#tAiState"); pg.wait_for_function("()=>document.querySelector('#tAiState').textContent!=='Kontrol ediliyor…'")
    check("Anahtar tanımlı değilse: 'Anahtar eksik' ve ne yapılacağı", pg.locator("#tAiState").inner_text() == "Anahtar eksik" and "ANTHROPIC_API_KEY" in pg.locator("#tAiText").inner_text())
    pg.goto(BASE + "/#ogretmen-gunluk"); pg.wait_for_selector("#tStart"); pg.click("#tStart"); wait_ready(pg)
    check("Anahtar yokken konuşma: anlaşılır neden + kural tabanlı devam", "API anahtarı tanımlı değil" in pg.locator("#tErr").inner_text() and "How are you today?" in lastT(pg))
    check("Hata testlerinde sayfa hatası yok", not [e for e in pg.errs if "pageerror" in e], pg.errs[:3])
    ctx.close()

    # ===== 4. Mobil =====
    ctx, pg = page(w=390, h=844); pg.goto(BASE + "/#ogretmen-serbest"); pg.wait_for_selector("#tStart"); pg.click("#tStart"); wait_ready(pg)
    for x in ["I go to market yesterday", "I bought apples and bread", "anlamadım"]: typed(pg, x)
    bn = pg.locator("#bnav").bounding_box(); ctrl = pg.locator("#tCtrl").bounding_box()
    check("390px: yapay zekâ sohbetinde taşma yok, kontroller alt menünün üstünde", pg.evaluate("document.documentElement.scrollWidth") <= 390 and ctrl["y"] + ctrl["height"] <= bn["y"] + 1)
    pg.goto(BASE + "/#ogretmen"); pg.wait_for_selector("#tAi"); pg.wait_for_timeout(500)
    check("390px: öğretmen sayfası ve bağlantı paneli taşmıyor", pg.evaluate("document.documentElement.scrollWidth") <= 390)
    pg.screenshot(path="/tmp/f3/ai_mobil_ana.png")
    ctx.close()

    # ===== 5. Kodda anahtar ve puan kalıntısı yok =====
    src = {f: open(f).read() for f in glob.glob("js/**/*.js", recursive=True) + ["index.html"]}
    check("Sitenin kodunda API anahtarı ya da Anthropic adresi yok", not any(re.search(r"sk-ant-|x-api-key|api\.anthropic\.com", c) for c in src.values()))
    check("Telaffuz puanı kodu yok (sc-score, %80, score >=)", not any(re.search(r"sc-score|%80|score\s*>=", c) for f, c in src.items() if "/data/" not in f))
    b.close()
print("\nSONUÇ:", sum(r[1] for r in results), "/", len(results), "geçti")
