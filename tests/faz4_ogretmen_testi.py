# Faz 4 testleri: sesli öğretmen (konuşma tanıma ve sesli yanıt ayrı ayrı), izinler, desteklenmeyen tarayıcı,
# telaffuz puanının kaldırılması, ilerlemenin korunması, mobil/masaüstü.
# Mikrofon ve ses: tarayıcıya sahte SpeechRecognition ve sahte speechSynthesis yerleştirilir (gerçek ses kullanılmaz).
# Çalıştırma: proje klasöründe "python3 -m http.server 8765", sonra "BR=chromium python3 tests/faz4_ogretmen_testi.py"
import json, os, datetime, glob, re
from playwright.sync_api import sync_playwright
BASE = "http://localhost:8765"
results = []
def check(name, cond, detail=""):
    results.append((name, bool(cond))); print(("PASS " if cond else "FAIL ") + name, "" if cond else detail)

T = datetime.date.today(); D = lambda n: str(T - datetime.timedelta(days=n))
LEGACY = {"v": 2, "start": D(8), "done": {str(d): D(9 - d) for d in range(1, 8)}, "tests": {"1": {"pct": 89, "best": 89, "n": 9, "date": D(0)}},
          "srs": {f"L1-{i}": {"en": w, "tr": "k", "ok": "o", "src": "Gün 1", "l": 2, "due": D(-3), "good": 1, "bad": 0, "last": ""} for i, w in enumerate(["engineer", "machine", "hospital", "boss"])},
          "fav": [["Hold on", "Bekle"]], "units": {"0": True}, "activity": {D(0): 600}, "quizBest": 18, "speak": {"n": 4, "sum": 300, "scored": 4, "issues": 1},
          "settings": {"theme": "light", "rate": 0.9, "voice": ""}, "last": {"route": "bugun"}}

# Sahte konuşma tanıma: window.__say listesinden sırayla "duyar"; window.__sttError verilirse o hatayı verir
FAKE_SR = """(()=>{window.__say=[];window.__sttError=null;window.__sttStarts=0;
class FakeSR{constructor(){this.lang='';this.interimResults=false;this.maxAlternatives=1;this.continuous=false}
 start(){window.__sttStarts++;const me=this;setTimeout(()=>{me.onstart&&me.onstart();
  if(window.__sttError){const er=window.__sttError;setTimeout(()=>{me.onerror&&me.onerror({error:er});me.onend&&me.onend()},30);return}
  const t=window.__say.shift()||'';const alts=Array.isArray(t)?t:[t];
  setTimeout(()=>{if(alts[0]){const part={0:{transcript:alts[0].split(' ').slice(0,2).join(' ')},length:1,isFinal:false};me.onresult&&me.onresult({resultIndex:0,results:{0:part,length:1}})}
   setTimeout(()=>{if(alts[0]){const fin=alts.map(a=>({transcript:a}));fin.isFinal=true;fin[Symbol.iterator]=Array.prototype[Symbol.iterator];me.onresult&&me.onresult({resultIndex:0,results:{0:fin,length:1}})}me.onend&&me.onend()},40)},40)},20)}
 stop(){} abort(){this.onend&&this.onend()}}
window.SpeechRecognition=FakeSR;window.webkitSpeechRecognition=FakeSR})()"""
# Sahte ses motoru: söylenen metinleri ve hızı kaydeder
FAKE_TTS = """(()=>{window.__spoken=[];const fake={speaking:false,speak(u){window.__spoken.push({text:u.text,rate:u.rate,lang:u.lang});setTimeout(()=>{u.onend&&u.onend()},30)},cancel(){},getVoices(){return[]},onvoiceschanged:null};
Object.defineProperty(window,'speechSynthesis',{value:fake,configurable:true})})()"""
NO_SR = "(()=>{delete window.SpeechRecognition;delete window.webkitSpeechRecognition;Object.defineProperty(window,'SpeechRecognition',{value:undefined});Object.defineProperty(window,'webkitSpeechRecognition',{value:undefined})})()"
NO_TTS = "(()=>{Object.defineProperty(window,'speechSynthesis',{value:undefined,configurable:true})})()"
PERM = lambda st: "(()=>{const q=navigator.permissions&&navigator.permissions.query;if(navigator.permissions)navigator.permissions.query=async d=>d&&d.name==='microphone'?{state:'%s'}:q.call(navigator.permissions,d)})()" % st
STATE = "async()=>JSON.parse(JSON.stringify((await import('/js/store.js')).state()))"

with sync_playwright() as p:
    b = getattr(p, os.environ.get("BR", "chromium")).launch()
    def page(w=1280, h=900, data=LEGACY, inits=(FAKE_SR, FAKE_TTS)):
        ctx = b.new_context(viewport={"width": w, "height": h}); pg = ctx.new_page(); pg.errs = []
        pg.on("pageerror", lambda e: pg.errs.append("pageerror: " + str(e)))
        pg.on("console", lambda m: pg.errs.append(m.text) if m.type == "error" else None)
        for s in inits: pg.add_init_script(s)
        if data is not None:
            pg.goto(BASE + "/css/style.css"); pg.evaluate("d=>{localStorage.clear();localStorage.setItem('ing90v2',JSON.stringify(d))}", data)
        return ctx, pg
    def start(pg, sid):
        pg.goto(BASE + f"/#ogretmen-{sid}"); pg.wait_for_selector("#tStart"); pg.click("#tStart")
        pg.wait_for_function("()=>document.querySelector('#tch').dataset.st==='idle'", timeout=8000)
    def talk(pg, said):
        pg.evaluate("s=>window.__say.push(s)", said); pg.click("#tMic")
        pg.wait_for_function("()=>['idle','done','error'].includes(document.querySelector('#tch').dataset.st) && !window.__say.length", timeout=8000)
        pg.wait_for_timeout(60)
    def typed(pg, text):
        pg.fill("#tType input", text); pg.click("#tType button")
        pg.wait_for_function("()=>['idle','done','error'].includes(document.querySelector('#tch').dataset.st)", timeout=8000); pg.wait_for_timeout(60)
    lastT = lambda pg: pg.locator(".tm.t").last.inner_text()
    spoken = lambda pg: pg.evaluate("window.__spoken.map(s=>s.text)")

    # ===== 1. Konuşma tanıma (sesli giriş) ve sesli yanıt — uçtan uca =====
    ctx, pg = page()
    before = pg.evaluate("()=>localStorage.getItem('ing90v2')")
    start(pg, "tanisma")
    check("Sesli yanıt: açılış cümlesi seslendirildi (İngilizce)", len(spoken(pg)) == 1 and "What's your name?" in spoken(pg)[0] and pg.evaluate("window.__spoken[0].lang") == "en-US")
    check("Başlangıç seviyesi: Türkçe çeviri otomatik açık", pg.is_checked("#tTr") and pg.locator(".tm.t .tr").first.is_visible())
    talk(pg, "My name is Hasan")
    check("Sesli giriş: konuşma yazıya çevrildi ve kullanıcı balonunda göründü", pg.locator(".tm.u").last.inner_text().strip() == "My name is Hasan" and pg.evaluate("window.__sttStarts") == 1)
    check("Öğretmen söyleneni 'anladı' (ismi yakaladı) ve sonraki soruyu sordu", "Nice to meet you, Hasan!" in lastT(pg) and "Where are you from?" in lastT(pg))
    check("Sesli yanıt: öğretmenin cevabı seslendirildi (metinle aynı)", spoken(pg)[-1] == pg.locator(".tm.t .en").last.inner_text())
    talk(pg, "anlamadım")
    t = lastT(pg)
    check("Anlamadım (başlangıç seviyesi): daha basit İngilizce + Türkçe açıklama", "Your city? Your country?" in t and "Nereli olduğunu soruyor" in t)
    check("Anlamadım: öğretmen yavaş konuştu", pg.evaluate("window.__spoken.at(-1).rate") < pg.evaluate("window.__spoken[0].rate"))
    talk(pg, "I'm from Hatay")
    talk(pg, "I live in Osmaniye")
    talk(pg, "I am engineer")
    t = lastT(pg)
    check("Gramer: konuşmayı kesmeden düzeltme ('I'm an engineer') ve sonraki soru", 'we say "I\'m an engineer"' in t and "Do you like your job?" in t and "Küçük düzeltme" in t)
    check("Programdan kelime kullanımı fark edildi ('engineer')", 'you used "engineer" from your lessons' in t)
    talk(pg, "Ben işimi seviyorum")
    check("Türkçe cevap: İngilizce denemeye yönlendirdi, örnek verdi, aynı soruda kaldı", "Let's try it in English" in lastT(pg) and "Do you like your job?" not in lastT(pg).split("You can say")[0])
    talk(pg, "Yes I do it is interesting")
    check("Evet/hayır sorusuna uygun tepki ve Kalıplar'dan 'benden sonra tekrar et' adımı", "That's great to hear!" in lastT(pg) and "Say after me" in lastT(pg))
    phrase = re.search(r'Say after me: "([^"]+)"', lastT(pg)).group(1)
    check("Tekrar adımındaki kalıp Kalıplar sekmesinden geliyor", pg.evaluate("async p=>(await import('/js/data/patterns.js')).default.filter(c=>['tanisma','kisisel'].includes(c.id)).some(c=>c.items.some(i=>i[0]===p))", phrase))
    # Yanlış: kelime değiştir
    wrong = phrase.replace("you", "ju", 1) if "you" in phrase else phrase.split(" ")[0] + " xyz " + " ".join(phrase.split(" ")[1:])
    talk(pg, wrong)
    t = lastT(pg)
    check("Telaffuz: farklı duyulan kelime için somut ipucu, puan yok", "Telaffuz geri bildirimi" in t and "%" not in t and re.search(r"\d+\s*/\s*100", t) is None and "Almost" in t, t[:300])
    talk(pg, [phrase.lower().strip(".?!"), "something else"])
    check("Telaffuz: doğru tekrar edilince olumlu ve kısa geri bildirim, devam", re.search(r"Well done|[Cc]lear|Perfect", lastT(pg)) is not None)
    n_before = pg.locator(".tm").count()
    pg.click("#tAgain"); pg.wait_for_timeout(200)
    check("'Tekrar söyle' son cümleyi yeniden seslendiriyor, konuşmaya mesaj eklemiyor", spoken(pg)[-1] == spoken(pg)[-2] and pg.locator(".tm").count() == n_before)
    pg.click("#tEnd"); pg.wait_for_selector(".tsum")
    sm = pg.locator(".tsum").inner_text()
    check("Konuşmayı bitir: öğrenme raporu, gramer düzeltmeleri ve telaffuz notları", "Öğrenme raporu" in sm and "I am engineer" in sm and "Telaffuz notları" in sm and not re.search(r"\d+\s*%|%\s*\d+", sm))
    st = pg.evaluate(STATE)
    h = [x for x in st["history"] if x.get("type") == "teacher"]
    check("İlerleme kaydı: pratik history deposuna, düzeltme mistakes deposuna yazıldı", len(h) == 1 and h[0]["ref"] == "tanisma" and h[0]["answered"] >= 5 and len(st["mistakes"]) >= 1 and st["mistakes"][0]["ruleId"])
    check("Mevcut ilerleme korunuyor (dersler, testler, kartlar, defter)", sorted(st["done"]) == sorted(LEGACY["done"]) and st["tests"] == LEGACY["tests"] and set(LEGACY["srs"]) <= set(st["srs"]) and st["fav"] == LEGACY["fav"])
    check("Eski yedek kopya (ing90v2) değişmedi", pg.evaluate("()=>localStorage.getItem('ing90v2')") == before)
    pg.reload(); pg.wait_for_timeout(700)
    st2 = pg.evaluate(STATE)
    check("Yenilemeden sonra pratik kaydı ve düzeltmeler duruyor", len([x for x in st2["history"] if x.get("type") == "teacher"]) == 1 and len(st2["mistakes"]) == len(st["mistakes"]))
    pg.goto(BASE + "/#ogretmen"); pg.wait_for_selector(".tcard")
    check("Öğretmen sayfası son pratiği listeliyor", "Tanışma" in pg.locator(".thist").inner_text())
    # İkinci oturum: id'ler çakışmıyor
    start(pg, "restoran"); typed(pg, "no"); typed(pg, "two"); pg.click("#tEnd"); pg.wait_for_selector(".tsum")
    st3 = pg.evaluate(STATE); ids = [x["id"] for x in st3["history"]]
    check("İkinci pratik ayrı kayıt olarak eklendi (kimlikler benzersiz)", len(ids) == 2 and len(set(ids)) == 2)
    check("Uçtan uca turda konsol hatası yok", not pg.errs, pg.errs[:3])
    ctx.close()

    # ===== 2. Sayfadan çıkınca: mikrofon ve ses kapanıyor, yarım pratik kaydediliyor =====
    ctx, pg = page()
    start(pg, "gunluk"); talk(pg, "I'm fine thanks")
    pg.evaluate("location.hash='#dersler'"); pg.wait_for_timeout(500)
    st = pg.evaluate(STATE)
    check("Yarıda bırakılan pratik kaydedildi (bitmedi olarak)", any(x.get("type") == "teacher" and x["finished"] is False for x in st["history"]))
    ctx.close()

    # ===== 3. Mikrofon izinleri ve hatalar =====
    ctx, pg = page()
    start(pg, "tanisma"); pg.evaluate("window.__sttError='not-allowed'"); pg.click("#tMic")
    pg.wait_for_function("()=>document.querySelector('#tch').dataset.st==='error'")
    check("İzin reddedildi: anlaşılır mesaj ve 'yazabilirsin' durumu", "Mikrofon izni verilmedi" in pg.locator("#tErr").inner_text() and "Mikrofon izni yok" in pg.locator("#tStatus").inner_text())
    pg.evaluate("window.__sttError=null"); typed(pg, "My name is Ali")
    check("İzin yokken yazarak konuşma devam ediyor", "Nice to meet you, Ali!" in lastT(pg) and pg.locator("#tErr").is_hidden())
    pg.evaluate("window.__sttError='no-speech'"); pg.click("#tMic"); pg.wait_for_function("()=>document.querySelector('#tch').dataset.st==='error'")
    check("Ses duyulmadı: ayrı mesaj", "Ses duyamadım" in pg.locator("#tErr").inner_text())
    pg.evaluate("window.__sttError='network'"); pg.click("#tMic"); pg.wait_for_function("()=>document.querySelector('#tErr').textContent.includes('internet')")
    check("Ağ hatası: ayrı mesaj", "internet bağlantısı" in pg.locator("#tErr").inner_text())
    ctx.close()
    for stt_state, txt in [("denied", "mikrofon izni kapalı"), ("prompt", "mikrofon izni isteyecek")]:
        ctx, pg = page(inits=(FAKE_SR, FAKE_TTS, PERM(stt_state))); pg.goto(BASE + "/#ogretmen"); pg.wait_for_selector(".tcard"); pg.wait_for_timeout(300)
        check(f"İzin durumu '{stt_state}': sayfada açıklama gösteriliyor", txt in pg.locator("#tPerm").inner_text() and pg.locator("#tPerm").is_visible())
        ctx.close()

    # ===== 4. Desteklenmeyen tarayıcı =====
    ctx, pg = page(inits=(NO_SR, FAKE_TTS)); start(pg, "restoran")
    check("Konuşma tanıma yok: açıklama, mikrofon düğmesi yok, yazı alanı var", "konuşma tanımayı desteklemiyor" in pg.locator("#tch").inner_text() and pg.locator("#tMic").count() == 0 and pg.locator("#tType input").is_visible())
    typed(pg, "No I don't"); check("Konuşma tanıma yokken yazarak sohbet çalışıyor ve öğretmen yine sesli konuşuyor", "How many people?" in lastT(pg) and len(spoken(pg)) == 2)
    ctx.close()
    ctx, pg = page(inits=(FAKE_SR, NO_TTS)); start(pg, "restoran")
    check("Sesli yanıt yok: açıklama gösteriliyor, cevaplar yazılı", "sesli yanıt yok" in pg.locator("#tch").inner_text() and "reservation" in lastT(pg))
    talk(pg, "No I don't"); check("Sesli yanıt yokken konuşma tanıma ile sohbet çalışıyor", "How many people?" in lastT(pg))
    check("Desteklenmeyen tarayıcı testlerinde sayfa hatası yok", not [e for e in pg.errs if "pageerror" in e], pg.errs[:3])
    ctx.close()

    # ===== 5. Program entegrasyonu ve seviye =====
    ctx, pg = page(); pg.goto(BASE + "/#ogretmen-ders"); pg.wait_for_selector("#tStart")
    day = pg.evaluate("async()=>(await import('/js/store.js')).programDay()")
    words = pg.evaluate("async d=>(await import('/js/data/lessons.js')).VOCAB.filter(w=>w.d===d).map(w=>w.en)", day)
    check("Bugünün dersi: yan panelde günün kelimeleri", all(w in pg.locator(".tside").inner_text() for w in words[:3]))
    pg.click("#tStart"); pg.wait_for_function("()=>document.querySelector('#tch').dataset.st==='idle'")
    check("Bugünün dersi: program gününü söylüyor", f"day {day}" in lastT(pg))
    talk(pg, "Yes I'm ready")
    check("Bugünün dersi: günün kelimesiyle cümle kurmasını istiyor", f'"{words[0]}"' in lastT(pg))
    talk(pg, f"I like my {words[0]}")
    check("Kelime kullanılınca kabul edildi, sıradaki kelimeye geçildi", f'"{words[1]}"' in lastT(pg))
    ctx.close()
    lvl = {}
    for n, key in [(0, 1), (35, 2), (70, 3)]:
        d2 = {**LEGACY, "done": {str(d): D(1) for d in range(1, n + 1)}}
        ctx, pg = page(data=d2); pg.goto(BASE + "/#ogretmen"); pg.wait_for_selector(".tcard")
        lvl[key] = (pg.locator(".head-row .pill").inner_text(), pg.evaluate("async()=>{const E=await import('/js/teacher/engine.js');const {SCRIPTS}=await import('/js/teacher/scripts.js');const s=E.createSession(SCRIPTS[0],{level:%d});return s.turns.length}" % key))
        if key == 2:
            pg.goto(BASE + "/#ogretmen-tanisma"); pg.wait_for_selector("#tStart")
            check("B1 seviyesi: Türkçe çeviri varsayılan kapalı", not pg.is_checked("#tTr"))
            pg.click("#tStart"); pg.wait_for_function("()=>document.querySelector('#tch').dataset.st==='idle'")
            typed(pg, "I don't understand"); t1 = lastT(pg); typed(pg, "I don't understand"); t2 = lastT(pg)
            check("B1: anlamadığında önce basit İngilizce (Türkçesiz), ikincide Türkçe açıklama", "Your name?" in t1 and "Adını soruyor" not in t1 and "Adını soruyor" in t2)
        ctx.close()
    check("Seviye tamamlanan derse göre: Başlangıç / Orta / İleri", "Başlangıç" in lvl[1][0] and "Orta" in lvl[2][0] and "İleri" in lvl[3][0], lvl)
    check("Seviye yükseldikçe ek sorular açılıyor", lvl[1][1] < lvl[2][1] < lvl[3][1], lvl)

    # ===== 5b. Özel isimlerde yanlış olumlu yok =====
    ctx, pg = page(); pg.goto(BASE + "/#bugun"); pg.wait_for_selector(".mods")
    r = pg.evaluate("""async()=>{const C=await import('/js/speakcheck.js');return [C.compare("It's between Europe and Asia.","it's between europe and zzz").exact, C.compare("My name is Hasan.","my name is hassan").exact, C.compare("I live in Osmaniye.","i live in osmania").exact, C.compare("I think so.","i sink so").exact]}""")
    check("Karşılaştırma: farklı kelime özel isim diye doğru sayılmıyor; benzer yazımlar esnek", r == [False, True, True, False], r)
    ctx.close()

    # ===== 6. Telaffuz puanı tamamen kaldırıldı =====
    ctx, pg = page(); pg.goto(BASE + "/#ders-1"); pg.wait_for_selector("[data-sc]")
    btn = pg.locator("[data-sc][data-expected]").first; exp = btn.get_attribute("data-expected")
    pg.evaluate("s=>window.__say.push(s)", exp.replace(exp.split(" ")[-1], "banana")); btn.click()
    pg.wait_for_selector(".sc-res", timeout=8000); res = pg.locator(".sc-res").first.inner_text()
    check("Ders konuşma kontrolü: yüzde puan yok, öğretici açıklama var", "%" not in res and pg.locator(".sc-score").count() == 0 and "puanı ya da ses ölçümü değildir" in res and "farklı" in res)
    pg.evaluate("s=>window.__say.push(s)", exp); btn.click(); pg.wait_for_timeout(500)
    res = pg.locator(".sc-res").first.inner_text()
    check("Doğru söylenince abartısız sonuç ('Harika' yok, puan yok)", "bütün kelimelerini" in res and "Harika" not in res and "%" not in res)
    pg.goto(BASE + "/#bugun"); pg.wait_for_selector(".mods")
    check("Bugün paneli: konuşma yüzdesi yok", "Konuşma kontrolü denemesi" in pg.locator("#app").inner_text() and not re.search(r"Konuşma kontrolü[^\n]*%", pg.locator("#app").inner_text()))
    src = " ".join(open(f).read() for f in glob.glob("js/**/*.js", recursive=True) if "/data/" not in f)
    check("Kodda telaffuz puanı üreten/gösteren yer kalmadı (sc-score, %80, score >=)", "sc-score" not in src and "%80" not in src and not re.search(r"score\s*>=", src))
    # Senaryoda replik açılması
    sid = pg.evaluate("async()=>(await import('/js/data/scenarios.js')).default[0].id")
    pg.goto(BASE + f"/#konusma-{sid}"); pg.wait_for_selector("[data-mode='B']"); pg.click("[data-mode='B']"); pg.wait_for_timeout(200)
    while pg.locator("#pSay").is_hidden(): pg.click("#pNext"); pg.wait_for_timeout(60)
    line = pg.get_attribute("#pSay", "data-expected"); pg.evaluate("s=>window.__say.push(s)", line); pg.click("#pSay"); pg.wait_for_timeout(600)
    check("Senaryo: replik bütün kelimeler tanınınca açılıyor (yüzde eşiği yok)", pg.locator(".sl.cur .masked").count() == 0 and "%" not in pg.locator("#pHint").inner_text())
    check("Puan testlerinde konsol hatası yok", not pg.errs, pg.errs[:3])
    ctx.close()

    # ===== 7. Mobil ve masaüstü =====
    for w, h in [(390, 844), (768, 1024), (1280, 900)]:
        ctx, pg = page(w, h)
        bad = []
        for r in ["ogretmen", "ogretmen-tanisma", "ogretmen-ders", "bugun"]:
            pg.goto(BASE + "/#" + r); pg.wait_for_timeout(400)
            if pg.evaluate("document.documentElement.scrollWidth") > w: bad.append(r)
        start(pg, "seyahat")
        for x in ["yes", "anlamadım", "It's under Hasan Güneş", "three nights"]: typed(pg, x)
        if pg.evaluate("document.documentElement.scrollWidth") > w: bad.append("oturum")
        mic = pg.locator("#tMic").bounding_box(); inp = pg.locator("#tType input").bounding_box()
        check(f"{w}px: taşma yok; mikrofon ve yazı alanı ekranda görünür", not bad and mic and inp and mic["y"] + mic["height"] <= h and inp["y"] + inp["height"] <= h and inp["width"] > 120, (bad, mic, inp))
        if w == 390:
            check("390px: alt menüde 'Öğretmen' aktif", pg.locator("#bnav a.cur").get_attribute("href") == "#ogretmen")
            pg.wait_for_timeout(500); last = pg.locator(".tm").last.bounding_box(); ctrl = pg.locator("#tCtrl").bounding_box()
            check("390px: son mesaj kontrol alanının altında kalmıyor", last["y"] < ctrl["y"], (last, ctrl))
            bn = pg.locator("#bnav").bounding_box()
            check("390px: kontrol alanı alt menünün arkasında kalmıyor", ctrl["y"] + ctrl["height"] <= bn["y"] + 1, (ctrl, bn))
        check(f"{w}px: konsol hatası yok", not pg.errs, pg.errs[:3])
        ctx.close()
    b.close()
print("\nSONUÇ:", sum(r[1] for r in results), "/", len(results), "geçti")
