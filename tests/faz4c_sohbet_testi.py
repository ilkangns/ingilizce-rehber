# Güçlendirilmiş kural tabanlı öğretmen testleri (API yok):
# öğretmenin kendi cevapları, konuya göre ek soru, yansıtma, serbest sohbet, yeni senaryolar, gramer yanlış olumlusu.
# Çalıştırma: proje klasöründe "python3 -m http.server 8765", sonra "BR=chromium python3 tests/faz4c_sohbet_testi.py"
import os, re
from playwright.sync_api import sync_playwright
BASE = "http://localhost:8765"
results = []
def check(name, cond, detail=""):
    results.append((name, bool(cond))); print(("PASS " if cond else "FAIL ") + name, "" if cond else detail)
FAKE_SR = """(()=>{window.__say=[];class F{start(){const me=this;setTimeout(()=>{me.onstart&&me.onstart();const t=window.__say.shift()||'';setTimeout(()=>{if(t){const fin=[{transcript:t}];fin.isFinal=true;fin[Symbol.iterator]=Array.prototype[Symbol.iterator];me.onresult&&me.onresult({resultIndex:0,results:{0:fin,length:1}})}me.onend&&me.onend()},40)},20)}stop(){}abort(){this.onend&&this.onend()}}
window.SpeechRecognition=F;window.webkitSpeechRecognition=F})()"""
FAKE_TTS = """(()=>{window.__spoken=[];Object.defineProperty(window,'speechSynthesis',{value:{speaking:false,speak(u){window.__spoken.push(u.text);setTimeout(()=>u.onend&&u.onend(),20)},cancel(){},getVoices(){return[]},onvoiceschanged:null},configurable:true})})()"""
# Motor düzeyinde konuşma: [(senaryo, [cevaplar], seviye)] → öğretmen cevapları
CONVO = r"""async ([id, lines, lvl]) => {
 const E = await import('/js/teacher/engine.js'); const { SCRIPTS, FREE_SCRIPT } = await import('/js/teacher/scripts.js');
 const sc = id === 'serbest' ? FREE_SCRIPT : SCRIPTS.find(x => x.id === id);
 const s = E.createSession(sc, { level: lvl || 1, patterns: [["I think so.", "Ay tink so.", "Sanırım öyle."]], knownWords: [] });
 const out = [E.opening(s).en]; for (const l of lines) out.push(E.respond(s, l).en); out.push(s.done ? 'BİTTİ' : ''); return out }"""

with sync_playwright() as p:
    b = getattr(p, os.environ.get("BR", "chromium")).launch()
    ctx = b.new_context(); pg = ctx.new_page(); errs = []
    pg.on("pageerror", lambda e: errs.append(str(e))); pg.on("console", lambda m: errs.append(m.text) if m.type == "error" else None)
    pg.goto(BASE + "/#bugun"); pg.wait_for_selector(".mods")
    conv = lambda sid, lines, lvl=1: pg.evaluate(CONVO, [sid, lines, lvl])

    # --- Öğretmen kendi cevabını veriyor ---
    r = conv("gunluk", ["I'm fine, and you?"])
    check("'I'm fine, and you?': öğretmen kendi halini söyleyip sonraki soruya geçiyor (tek cevap)", r[1].startswith("I'm great, thanks for asking!") and "What did you do today?" in r[1] and "good too" not in r[1], r[1])
    r = conv("tanisma", ["My name is Ali", "Where are you from?"])
    check("Yalnızca soru ('Where are you from?'): öğretmen cevaplayıp aynı soruyu öğrenciye geri soruyor", "I'm from London" in r[2] and r[2].endswith("Where are you from?"), r[2])
    r = conv("restoran", ["What do you do?"])
    check("Role uygun kendi cevabı (garson)", "I'm a waiter here" in r[1], r[1])
    # --- Konuya göre ek soru ---
    r = conv("gunluk", ["I'm good", "I went to work and I played football", "I watch it on TV"])
    check("Konuya göre ek soru: futbol → 'oynar mısın, izler misin?'", "Football is so exciting!" in r[2] and "Do you play football or watch it on TV?" in r[2], r[2])
    check("Ek sorudan sonra senaryoya dönülüyor", "Do you usually wake up early?" in r[3], r[3])
    r = conv("gunluk", ["I'm tired", "I worked", "Yes at six", "I like music"], 1)
    fu = sum(1 for x in r if any(q in x for q in ["What do you do to relax?", "What kind of music do you like?", "What do you like most about your job?"]))
    check("Başlangıç seviyesinde en çok 2 ek soru", fu <= 2, r)
    r = conv("tanisma", ["I'm Ali", "I'm from Hatay", "I live in Adana", "I'm an engineer"])
    check("Sıradaki soru zaten aynı konudaysa ek soru eklenmiyor (iş → 'Do you like your job?')", "Do you like your job?" in r[4], r[4])
    # --- Yansıtma ---
    r = conv("gunluk", ["I'm good", "I watched a film on Netflix with my wife"])
    check("Yansıtma: zamirler çevriliyor, özel yazım korunuyor ya da konu ek sorusu geliyor", re.search(r"You watched a film on Netflix with your|I love movies too", r[2]) is not None, r[2])
    rf = pg.evaluate("async()=>{const T=await import('/js/teacher/talk.js');return [T.reflect('I love cooking for my family'),T.reflect('I was at home with my TV'),T.reflect('I don\\'t know'),T.reflect('Yes')]}")
    check("Yansıtma: zamir çevirisi (I→you, my→your, I was→you were), uygunsuz durumda yok", rf == ["You love cooking for your family?", "You were at home with your TV?", None, None], rf)
    # --- Serbest sohbet (API'siz) ---
    r = conv("serbest", ["food", "My favourite food is kebab", "Yes I can make pasta", "let's talk about travel", "Yes I love it"])
    check("Serbest sohbet: konu seçimi ve konunun soruları", "Let's talk about food" in r[1] and "favourite food" in r[1] and "Can you cook?" in r[2], r[:3])
    check("Serbest sohbet: aynı soru iki kez sorulmuyor", sum(1 for x in r if "favourite food" in x) == 1, r)
    check("Serbest sohbet: 'let's talk about travel' ile konu değişiyor", "Let's talk about travel" in r[4] and "Do you like travelling?" in r[4], r[4])
    r = conv("serbest", ["I don't know", "something"])
    check("Serbest sohbet: konu anlaşılmazsa bir kez seçenekleri söylüyor, sonra hobilere geçiyor", "No problem" in r[1] or "Please choose one topic" in r[1], r)
    r = conv("serbest", ["work"] + ["I like my job very much"] * 5 + ["no thanks"])
    check("Serbest sohbet: 'başka konu?' sorusuna hayır → konuşma bitiyor", r[-1] == "BİTTİ" and "end of our practice" in r[-2], r[-3:])
    r = conv("serbest", ["family"] + ["We are four people at home"] * 5 + ["yes let's talk about movies", "I like action movies"])
    check("Serbest sohbet: 'başka konu?' → evet + konu adı → yeni konu", "Let's talk about movies" in r[7], r[7])
    # --- Yeni senaryolar ---
    r = conv("doktor", ["I have a headache", "since yesterday"])
    check("Doktorda: şikâyet yakalanıyor ve kullanılıyor", "A headache? I'm sorry to hear that." in r[1], r[1])
    r = conv("davet", ["yes I'm free on Saturday", "sure I'd love to", "how about seven o'clock"])
    check("Davet: saat yakalanıyor, cümle büyük harfle başlıyor", r[3].startswith("Seven o'clock is perfect."), r[3])
    check("Gramer: 'How about seven o'clock?' artık hata sayılmıyor", "Small tip" not in r[3], r[3])
    gc = pg.evaluate("async()=>{const C=await import('/js/speakcheck.js');return [C.grammarCheck('How about go to the cinema?').length, C.grammarCheck('How about seven o clock?').length, C.grammarCheck('I am good at English').length, C.grammarCheck('I am interested in music').length]}")
    check("Gramer kuralı: 'How about go' yakalanıyor; 'How about seven', 'good at English', 'interested in music' doğru", gc[0] >= 1 and gc[1:] == [0, 0, 0], gc)
    for sid, first, ans, expect in [("isgorusmesi", "tell me a little about yourself", "My name is Hasan. I'm an engineer from Hatay.", "Where did you work before?"),
                                     ("ulasim", "Where to?", "To the airport, please.", "Which terminal?"),
                                     ("telefon", "How can I help you?", "I'd like to make an appointment.", "Can I have your name")]:
        r = conv(sid, [ans])
        check(f"Yeni senaryo '{sid}': açılış ve ilk geçiş", first in r[0] and expect in r[1], r[:2])
    counts = pg.evaluate("async()=>{const {SCRIPTS}=await import('/js/teacher/scripts.js');return SCRIPTS.map(s=>[s.id,s.turns.length,!!s.roleEn])}")
    check("11 senaryo, her birinde İngilizce rol ve en az 6 adım", len(counts) == 11 and all(c[1] >= 6 and c[2] for c in counts), counts)

    # --- Tarayıcıda, mikrofonla: serbest sohbet ve yeni senaryo ---
    ctx2 = b.new_context(viewport={"width": 390, "height": 844}); pm = ctx2.new_page(); e2 = []
    pm.on("pageerror", lambda e: e2.append(str(e))); pm.add_init_script(FAKE_SR); pm.add_init_script(FAKE_TTS)
    pm.goto(BASE + "/#ogretmen"); pm.wait_for_selector(".tcard")
    cards = pm.evaluate("[...document.querySelectorAll('.tcard')].map(a=>a.getAttribute('href'))")
    check("Öğretmen sayfasında 15 kart (bugünün dersi, 2 kişisel, serbest sohbet, 11 senaryo)", len(cards) == 15 and "#ogretmen-serbest" in cards and "#ogretmen-doktor" in cards, cards)
    check("Yapay zekâ ayarı en altta ve kapalı; sayfa yapay zekâ gerektirmediğini söylüyor", pm.evaluate("()=>{const a=document.querySelector('#tAi'),c=document.querySelector('.tscen');return !!(c.compareDocumentPosition(a)&Node.DOCUMENT_POSITION_FOLLOWING)&&!document.querySelector('#tAiSet').open}") and "internet ve API gerektirmez" in pm.locator("#app").inner_text())
    pm.goto(BASE + "/#ogretmen-serbest"); pm.wait_for_selector("#tStart"); pm.click("#tStart")
    pm.wait_for_function("()=>document.querySelector('#tch').dataset.st==='idle'")
    def talk(x): pm.evaluate("s=>window.__say.push(s)", x); pm.click("#tMic"); pm.wait_for_function("()=>!window.__say.length && ['idle','done'].includes(document.querySelector('#tch').dataset.st)"); pm.wait_for_timeout(60)
    talk("let's talk about family"); talk("There are four people in my family"); talk("And you?")
    t = pm.locator(".tm.t").last.inner_text()
    check("Mikrofonla serbest sohbet: konu, cevap ve 'And you?' çalışıyor (API isteği yok)", "I have one brother" in t and "Who are you closest to" in t, t)
    check("Mod etiketi gizli (yapay zekâ kurulmadığı için kafa karıştırmıyor)", pm.locator(".tmode").is_hidden())
    pm.click("#tEnd"); pm.wait_for_selector(".tsum")
    check("Serbest sohbet özeti ve kayıt", "Öğrenme raporu" in pm.locator(".tsum").inner_text() and any(h.get("ref") == "serbest" for h in pm.evaluate("async()=>(await import('/js/store.js')).state().history")))
    check("390px: taşma yok", pm.evaluate("document.documentElement.scrollWidth") <= 390)
    pm.goto(BASE + "/#ogretmen-doktor"); pm.wait_for_selector("#tStart"); pm.click("#tStart"); pm.wait_for_function("()=>document.querySelector('#tch').dataset.st==='idle'")
    talk("I have a sore throat")
    check("Mikrofonla 'Doktorda': şikâyet anlaşıldı", "A sore throat? I'm sorry to hear that." in pm.locator(".tm.t").last.inner_text())
    pm.screenshot(path="/tmp/f3/sohbet_mobil.png")
    check("Konsol / sayfa hatası yok", not errs and not e2, (errs + e2)[:3])
    ctx2.close(); ctx.close(); b.close()
print("\nSONUÇ:", sum(r[1] for r in results), "/", len(results), "geçti")
