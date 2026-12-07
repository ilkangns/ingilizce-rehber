# Faz 4.2 testleri: cevap çeşitliliği, serbest sohbette konu değiştirme, öğrenme raporu, hataları tekrar çalışma,
# mobil ses deneyimi (hız, otomatik dinleme, titreşim, ekran kilidi), öğrenilen kelimelerle kişisel konuşma.
# Mikrofon/ses/titreşim/ekran kilidi tarayıcıda sahte nesnelerle taklit edilir.
# Çalıştırma: proje klasöründe "python3 -m http.server 8765", sonra "BR=chromium python3 tests/faz42_ogretmen_testi.py"
import os, re, datetime, json
from playwright.sync_api import sync_playwright
BASE = "http://localhost:8765"
results = []
def check(name, cond, detail=""):
    results.append((name, bool(cond))); print(("PASS " if cond else "FAIL ") + name, "" if cond else detail)
T = datetime.date.today(); D = lambda n: str(T - datetime.timedelta(days=n))
FAKES = """(()=>{window.__say=[];window.__starts=0;window.__spoken=[];window.__vib=[];window.__wake={req:0,rel:0};
class F{start(){window.__starts++;const me=this;setTimeout(()=>{me.onstart&&me.onstart();const t=window.__say.shift()||'';setTimeout(()=>{if(t){const fin=[{transcript:t}];fin.isFinal=true;fin[Symbol.iterator]=Array.prototype[Symbol.iterator];me.onresult&&me.onresult({resultIndex:0,results:{0:fin,length:1}})}else{me.onerror&&me.onerror({error:'no-speech'})}me.onend&&me.onend()},40)},20)}stop(){}abort(){this.onend&&this.onend()}}
window.SpeechRecognition=F;window.webkitSpeechRecognition=F;
Object.defineProperty(window,'speechSynthesis',{value:{speaking:false,speak(u){window.__spoken.push({t:u.text,r:u.rate});setTimeout(()=>u.onend&&u.onend(),20)},cancel(){},getVoices(){return[]},onvoiceschanged:null},configurable:true});
try{Object.defineProperty(navigator,'vibrate',{value:ms=>{window.__vib.push(ms);return true},configurable:true})}catch(e){}
try{Object.defineProperty(navigator,'wakeLock',{value:{request:async()=>{window.__wake.req++;return{release:async()=>{window.__wake.rel++},addEventListener(){}}}},configurable:true})}catch(e){}})()"""
BASEDATA = {"v": 2, "start": D(8), "done": {str(d): D(9 - d) for d in range(1, 8)}, "tests": {}, "fav": [], "units": {}, "activity": {}, "quizBest": 0,
            "speak": {"n": 0, "sum": 0, "scored": 0, "issues": 0}, "settings": {"theme": "light", "rate": 0.9, "voice": ""}, "last": {"route": "bugun"}}
CONVO = r"""async ([id, lines, seed]) => {
 const E = await import('/js/teacher/engine.js'); const { SCRIPTS, FREE_SCRIPT } = await import('/js/teacher/scripts.js');
 const sc = id === 'serbest' ? FREE_SCRIPT : SCRIPTS.find(x => x.id === id);
 const s = E.createSession(sc, { level: 2, patterns: [["I think so.", "Ay tink so.", "Sanırım öyle."]], knownWords: [], rseed: seed });
 const out = [E.opening(s).en]; for (const l of lines) out.push(E.respond(s, l).en); return out }"""

with sync_playwright() as p:
    b = getattr(p, os.environ.get("BR", "chromium")).launch()
    def page(data=BASEDATA, w=390, h=844):
        ctx = b.new_context(viewport={"width": w, "height": h}); pg = ctx.new_page(); pg.errs = []
        pg.on("pageerror", lambda e: pg.errs.append(str(e))); pg.on("console", lambda m: pg.errs.append(m.text) if m.type == "error" else None)
        pg.add_init_script(FAKES)
        pg.goto(BASE + "/css/style.css"); pg.evaluate("d=>{localStorage.clear();if(d)localStorage.setItem('ing90v2',JSON.stringify(d))}", data)
        return ctx, pg
    def ready(pg): pg.wait_for_function("()=>['idle','done','error'].includes(document.querySelector('#tch').dataset.st)", timeout=10000); pg.wait_for_timeout(60)
    def start(pg, sid): pg.goto(BASE + f"/#ogretmen-{sid}"); pg.wait_for_selector("#tStart"); pg.click("#tStart"); ready(pg)
    def typed(pg, x): pg.fill("#tType input", x); pg.click("#tType button"); ready(pg)
    lastT = lambda pg: pg.locator(".tm.t").last.inner_text()

    # ===== 1. Cevap çeşitliliği =====
    ctx, pg = page(); pg.goto(BASE + "/#bugun"); pg.wait_for_selector(".mods")
    lines = ["I'm fine", "I worked all day", "Yes at six", "I like reading", "Because it is relaxing", "I think so.", "I'm going to visit my family"]
    runs = [pg.evaluate(CONVO, ["gunluk", lines, sd]) for sd in (1, 2, 3, 4)]
    check("Çeşitlilik: aynı cevaplara farklı oturumlarda farklı tepkiler", len({tuple(r) for r in runs}) >= 3, runs[:2])
    check("Çeşitlilik: aynı tohumla aynı konuşma (tekrarlanabilir)", pg.evaluate(CONVO, ["gunluk", lines, 7]) == pg.evaluate(CONVO, ["gunluk", lines, 7]))
    gen = pg.evaluate(r"""async()=>{const E=await import('/js/teacher/engine.js');const {SCRIPTS}=await import('/js/teacher/scripts.js');
      const sc={...SCRIPTS[0],turns:Array.from({length:12},(_,i)=>({q:`Question ${i}?`,tr:"",ex:"x"}))};const s=E.createSession(sc,{level:2,rseed:5});E.opening(s);
      const acks=[];for(let i=0;i<11;i++){acks.push(E.respond(s,"I like it very much today").en.split(/(?<=[!.])\s/)[0])}return acks}""")
    check("Çeşitlilik: art arda gelen genel tepkiler birbirini tekrar etmiyor", all(gen[i] != gen[i + 1] for i in range(len(gen) - 1)) and len(set(gen)) >= 6, gen)
    check("Soru metni geçiş cümlesiyle değişmiyor (yalnızca önüne kısa cümle eklenebiliyor)", all(("Do you usually wake up early?" in x) for r in runs for x in r if "wake up early" in x))

    # ===== 2. Serbest sohbette konu değiştirme =====
    conv = lambda lines, sd=3: pg.evaluate(CONVO, ["serbest", lines, sd])
    r = conv(["you choose"])
    check("Serbest: 'you choose' → öğretmen konu seçiyor", "Okay, I'll choose! Let's talk about" in r[1], r[1])
    r = conv(["can we talk about technology"])
    check("Serbest: yeni konu (teknoloji) ve 'can we talk about' kalıbı", "Let's talk about technology" in r[1], r[1])
    r = conv(["work", "I'm an engineer", "something else"])
    check("Serbest: 'something else' → konu seçme sorusu", "Sure, let's change the topic." in r[3] and "What do you want to talk about now?" in r[3], r[3])
    r = conv(["work", "I'm an engineer and I play football after work", "yes sure", "I like watching it"])
    check("Serbest: cevapta başka konu geçince öneri ('You mentioned sports')", "You mentioned sports. Shall we talk about sports next?" in r[2], r[2])
    check("Serbest: öneriye evet → konu değişiyor", "Let's talk about sports" in r[3], r[3])
    r = conv(["work", "I'm an engineer and I play football after work", "no let's continue"])
    check("Serbest: öneriye hayır → aynı konuda devam", "Okay, let's continue." in r[3] and "normal work day" in r[3], r[3])
    r = conv(["family", "We are four", "I'm closest to my brother", "We go to the park", "They live near us", "A trip to the sea", "you choose"])
    check("Serbest: konu sonunda 'you choose' → konuşulmamış yeni konu", "Okay, I'll choose! Let's talk about" in r[7] and "family" not in r[7].split("talk about")[1][:12], r[7])
    nt = pg.evaluate("async()=>Object.keys((await import('/js/teacher/talk.js')).FREE_TOPICS).length")
    check("Serbest: 10 konu bankası", nt == 10, nt)
    ctx.close()

    # ===== 3. Öğrenme raporu =====
    ctx, pg = page(w=1280, h=900); start(pg, "tanisma")
    for x in ["My name is Hasan", "I'm from Hatay", "I live in Osmaniye", "I am engineer", "Yes I do because I like machines", "I think so"]: typed(pg, x)
    pg.click("#tEnd"); pg.wait_for_selector(".tsum")
    rep = pg.locator(".tsum").inner_text()
    check("Rapor: başlık, süre/cevap/kelime/ortalama/farklı kelime/düzeltme kutuları", "Öğrenme raporu" in rep and all(k in rep for k in ["Süre", "İngilizce cevap", "Kelime", "Ortalama cümle uzunluğu", "Farklı kelime", "Düzeltme"]))
    tiles = pg.evaluate("[...document.querySelectorAll('.rt')].map(t=>[t.querySelector('span').textContent,t.querySelector('b').textContent])")
    td = dict((k, v) for k, v in tiles)
    check("Rapor: sayılar gerçek konuşmadan (6 cevap, 24 kelime, 1 düzeltme)", td.get("İngilizce cevap") == "6" and td.get("Kelime") == "24" and td.get("Düzeltme") == "1", tiles)
    check("Rapor: 'İyi gidenler', gruplanmış 'Düzeltmeler', 'Sıradaki adım'", "İyi gidenler" in rep and "Düzeltmeler" in rep and "I am engineer" in rep and "Sıradaki adım" in rep and "Hatalarımı çalış" in rep)
    check("Rapor: en uzun cümle gösteriliyor", "Yes I do because I like machines" in rep)
    h = [x for x in pg.evaluate("async()=>(await import('/js/store.js')).state().history") if x.get("type") == "teacher"]
    check("Rapor istatistikleri ilerleme kaydına yazıldı", h and h[-1]["words"] == 24 and h[-1]["sentences"] == 6 and h[-1]["avg"] > 0, h[-1] if h else None)
    pg.goto(BASE + "/#ogretmen"); start(pg, "tanisma")
    for x in ["My name is Hasan and I am happy today", "I'm from Hatay in the south of Turkey"]: typed(pg, x)
    pg.click("#tEnd"); pg.wait_for_selector(".tsum")
    check("Rapor: aynı senaryonun önceki pratiğiyle karşılaştırma", "Önceki Tanışma pratiğinde ortalama cümle uzunluğun" in pg.locator(".tsum").inner_text())
    if pg.locator(".tsum [data-addk]").count():
        pg.locator(".tsum [data-addk]").first.click(); pg.wait_for_timeout(300)
    check("Rapor sonrası sayfa hatası yok", not pg.errs, pg.errs[:3])
    ctx.close()

    # ===== 4. Önceki hataları tekrar çalışma =====
    ctx, pg = page(); pg.goto(BASE + "/#ogretmen"); pg.wait_for_selector(".tcard")
    check("Hata yokken kart bilgilendiriyor", "Henüz kayıtlı hatan yok" in pg.locator(".tcard.pers").first.inner_text())
    pg.goto(BASE + "/#ogretmen-hatalar"); pg.wait_for_selector(".state-box")
    check("Hata yokken 'Hatalarımı çalış' boş durum gösteriyor", "Henüz çalışılacak hatan yok" in pg.locator("#app").inner_text() and pg.locator("#tStart").count() == 0)
    start(pg, "tanisma")
    for x in ["My name is Ali", "I'm from Adana", "I live in Adana", "I am engineer", "He don't like it"]: typed(pg, x)
    pg.click("#tEnd"); pg.wait_for_selector(".tsum")
    ms = pg.evaluate("async()=>(await import('/js/store.js')).state().mistakes")
    check("Konuşmadaki hatalar kaydedildi (2 farklı kural)", len({m["ruleId"] for m in ms}) == 2, [m["ruleId"] for m in ms])
    pg.goto(BASE + "/#ogretmen"); pg.wait_for_selector(".tcard")
    check("Kart: 2 farklı hata, 2'si henüz çalışılmadı", "2 farklı hatayı" in pg.locator(".tcard.pers").first.inner_text() and "2 hata henüz çalışılmadı" in pg.locator(".tcard.pers").first.inner_text())
    start(pg, "hatalar")
    t0 = lastT(pg)
    check("Hata çalışması: önceki hatalı cümleyi gösterip doğrusunu istiyor", "Earlier you said:" in t0 and ("He don't like it" in t0 or "I am engineer" in t0), t0)
    first_bad = "He don't like it" if "He don't like it" in t0 else "I am engineer"
    first_ok = "He doesn't like it" if first_bad.startswith("He") else "I'm an engineer"
    typed(pg, first_bad)
    check("Aynı hata tekrarlanınca: 'Not quite' ve doğru örnek", "Not quite." in lastT(pg))
    typed(pg, first_ok)
    check("Doğru söylenince: tebrik ve sıradaki hata", re.search(r"correct now|fixed it|that's right|Exactly right", lastT(pg)) is not None and "Earlier you said:" in lastT(pg), lastT(pg))
    second_bad = "I am engineer" if first_bad.startswith("He") else "He don't like it"
    typed(pg, second_bad); typed(pg, second_bad)
    pg.wait_for_selector(".tsum", timeout=8000)
    rep = pg.locator(".tsum").inner_text()
    check("Rapor: hata çalışması sonuçları (biri doğru, biri henüz değil)", "Hata çalışması" in rep and "(doğru)" in rep and "henüz değil" in rep)
    ms = pg.evaluate("async()=>(await import('/js/store.js')).state().mistakes")
    fixed_rules = {m["ruleId"] for m in ms if m.get("fixed")}
    check("Doğru söylenen hata 'çalışıldı' işaretlendi, diğeri işaretlenmedi", len(fixed_rules) == 1 and len({m["ruleId"] for m in ms}) == 2, [(m["ruleId"][:30], m.get("fixed")) for m in ms])
    pg.goto(BASE + "/#ogretmen"); pg.wait_for_selector(".tcard")
    check("Kart güncellendi: 1 hata henüz çalışılmadı", "1 hata henüz çalışılmadı" in pg.locator(".tcard.pers").first.inner_text())
    pg.reload(); pg.wait_for_selector(".tcard"); pg.wait_for_timeout(300)
    check("Yenilemeden sonra 'çalışıldı' işareti korunuyor", "1 hata henüz çalışılmadı" in pg.locator(".tcard.pers").first.inner_text())
    ctx.close()

    # ===== 5. Öğrenilen kelimelerle kişisel konuşma =====
    data = json.loads(json.dumps(BASEDATA))
    data["srs"] = {"L1-1": {"en": "job", "tr": "iş", "ok": "cab", "src": "Gün 1", "l": 1, "due": D(1), "good": 1, "bad": 0, "last": ""},
                   "L2-0": {"en": "x", "tr": "y", "ok": "", "src": "Gün 2", "l": 3, "due": D(-5), "good": 3, "bad": 0, "last": ""}}
    ctx, pg = page(data)
    vocab = pg.evaluate("async()=>{const V=(await import('/js/data/lessons.js')).VOCAB;return V.filter(w=>w.id==='L1-1'||w.id==='L2-0').map(w=>[w.id,w.en,w.cat])}")
    start(pg, "kelimelerim")
    t0 = lastT(pg)
    check("Kelimelerim: ilk soru tekrar zamanı gelen kelimeyle ('job')", '"job"' in t0 and ("Tell me" in t0 or "Who or what" in t0), t0)
    check("Kelimelerim: yan panelde değil, soruda kelime ve Türkçe ipucu", "iş" in pg.locator(".tm.t").last.inner_text())
    typed(pg, "I like my new job very much")
    check("Kelime kullanılınca övgü ve sonraki kelime", re.search(r"Great sentence|used it well|Perfect use|Well done", lastT(pg)) is not None, lastT(pg))
    w2 = [v for v in vocab if v[0] == "L2-0"][0][1]
    typed(pg, "Okay")
    check("Kelime kullanılmayınca o kelimeyi kullanmaya teşvik", f'Try to use the word "' in lastT(pg), lastT(pg))
    pg.click("#tEnd"); pg.wait_for_selector(".tsum")
    rep = pg.locator(".tsum").inner_text()
    check("Rapor: kullanılan ve kullanılmayan kelimeler", "✓ job" in rep and "○" in rep)
    st = pg.evaluate("async()=>(await import('/js/store.js')).state().srs")
    check("Doğru kullanılan, tekrar zamanı gelen kelime tekrar listesinde ilerledi (job: seviye 1→2)", st["L1-1"]["l"] == 2 and st["L1-1"]["due"] > str(T), st["L1-1"])
    check("Raporda ilerleme açıkça yazıyor", "tekrar listende bir basamak ilerledi" in rep)
    ctx.close()

    # ===== 6. Mobil mikrofon ve ses deneyimi =====
    ctx, pg = page(); start(pg, "restoran")
    r0 = pg.evaluate("window.__spoken[0].r")
    check("Ekran kilidi: konuşma başlayınca ekranın kararmaması istendi", pg.evaluate("window.__wake.req") >= 1)
    pg.click("[data-speed='slow']"); pg.wait_for_timeout(300)
    r1 = pg.evaluate("window.__spoken.at(-1).r")
    check("Hız: 'Yavaş' seçilince öğretmen son cümleyi daha yavaş tekrarlıyor", r1 < r0 and pg.evaluate("JSON.parse(localStorage.getItem('ing90.teacher')).speed") == "slow", (r0, r1))
    pg.click("[data-speed='fast']"); pg.wait_for_timeout(300)
    check("Hız: 'Hızlı' daha hızlı", pg.evaluate("window.__spoken.at(-1).r") > r0)
    pg.click("[data-speed='normal']"); pg.wait_for_timeout(300)
    pg.evaluate("window.__say.push('No I don\\'t')"); pg.click("#tMic"); ready(pg)
    check("Titreşim: mikrofon açılırken kısa titreşim", len(pg.evaluate("window.__vib")) >= 1)
    st0 = pg.evaluate("window.__starts")
    pg.check("#tAuto"); pg.evaluate("window.__say.push('A table for two please')"); typed(pg, "Two people")
    pg.wait_for_function("n=>window.__starts>n", arg=st0, timeout=5000); ready(pg)
    check("Otomatik dinleme: öğretmen bitince mikrofon kendiliğinden açıldı ve cevap alındı", pg.evaluate("window.__starts") > st0 and "A table for two please" in pg.locator(".tm.u").last.inner_text())
    pg.wait_for_timeout(400)
    check("Otomatik dinlemede ses yoksa hata değil, sakin bir uyarı", pg.locator("#tErr").is_hidden() and "mikrofona dokun" in pg.locator("#tStatus").inner_text().lower() or pg.locator("#tch").get_attribute("data-st") in ("idle", "listening"))
    pg.uncheck("#tAuto")
    check("Ayarlar bu cihazda saklanıyor", pg.evaluate("JSON.parse(localStorage.getItem('ing90.teacher'))") == {"speed": "normal", "auto": False})
    pg.reload(); pg.wait_for_selector("#tStart")
    check("Hız tercihi yenilemede korunuyor", pg.locator("[data-speed].on").get_attribute("data-speed") == "normal")
    start(pg, "restoran"); pg.click("#tEnd"); pg.wait_for_timeout(300)
    check("Ekran kilidi konuşma bitince bırakıldı", pg.evaluate("window.__wake.rel") >= 1)
    rp = pg.locator(".tsum").inner_text()
    check("Cevapsız bitirilen konuşma: rapor bunu açıkça söylüyor, 'konuştun' / 'kaydedildi' demiyor", "hiç cevap vermeden bitirdin" in rp and "Kısa da olsa konuştun" not in rp and "ilerleme kaydına eklendi;" not in rp)
    sb = pg.evaluate("()=>{const r=document.querySelector('.taud').getBoundingClientRect();return [r.width,document.documentElement.scrollWidth]}")
    check("390px: ses ayarları taşmıyor", sb[1] <= 390, sb)
    pg.screenshot(path="/tmp/f3/f42_mobil.png", full_page=False)
    check("Mobil testlerinde sayfa hatası yok", not pg.errs, pg.errs[:3])
    ctx.close(); b.close()
print("\nSONUÇ:", sum(r[1] for r in results), "/", len(results), "geçti")
