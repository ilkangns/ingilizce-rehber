# Faz 2 depolama testleri (Playwright). Çalıştırma: proje klasöründe "python3 -m http.server 8765", sonra "BR=chromium python3 tests/faz2_depolama_testi.py" (BR: chromium | webkit | firefox)
import json, sys, time
from playwright.sync_api import sync_playwright
BASE="http://localhost:8765"
results=[]
def check(name, cond, detail=""):
    results.append((name, bool(cond), detail)); print(("PASS " if cond else "FAIL ")+name, detail)

legacy={"v":2,"start":"2026-10-31","done":{"1":"2026-11-01","2":"2026-11-02","3":"2026-11-03","34":"2026-12-03"},
 "tests":{"1":{"pct":89,"best":89,"n":9,"date":"2026-11-01"},"2":{"pct":67,"best":78,"n":9,"date":"2026-11-02"}},
 "srs":{f"L1-{i}":{"en":f"word{i}","tr":f"kelime{i}","ok":"ok","src":"Gün 1","l":i%7,"due":"2026-12-05","good":i,"bad":1,"last":"2026-12-01"} for i in range(6)},
 "fav":[["I'm on my way","Yoldayım"],["Take your time","Acele etme"],["It's kinda cold",""]],
 "units":{"0":True,"1":False},"activity":{"2026-12-01":900,"2026-12-02":1200,"2026-12-03":600},"quizBest":20,
 "speak":{"n":3,"sum":264,"scored":3,"issues":2},"settings":{"theme":"dark","rate":0.85,"voice":""},"last":{"route":"ders-34"}}
LEGACY_DATA=lambda o:{k:o[k] for k in ["done","tests","srs","fav","units","activity","quizBest","speak"]}

IDB_DUMP="""async()=>{const db=await new Promise((r,j)=>{const q=indexedDB.open('ingilizce90');q.onsuccess=()=>r(q.result);q.onerror=()=>j(q.error)});
 const names=[...db.objectStoreNames];const t=db.transaction(names,'readonly');const out={};
 await Promise.all(names.map(n=>new Promise(r=>{const q=t.objectStore(n).getAll();q.onsuccess=()=>{out[n]=q.result;r()}})));db.close();return out}"""
STATE="""async()=>{const m=await import('/js/store.js');return JSON.parse(JSON.stringify(m.state()))}"""

with sync_playwright() as p:
    import os; b=getattr(p, os.environ.get("BR","chromium")).launch()
    # ---------- 1. Eski localStorage verisi kayıpsız taşınıyor ----------
    ctx=b.new_context(); pg=ctx.new_page(); errs=[]
    pg.on("pageerror",lambda e:errs.append("pageerror: "+str(e)+" @ "+(e.stack or "")[:300])); pg.on("console",lambda m: errs.append(m.text) if m.type=="error" else None)
    pg.goto(BASE+"/css/style.css"); pg.evaluate("d=>localStorage.setItem('ing90v2',JSON.stringify(d))", legacy)
    pg.goto(BASE+"/#bugun"); pg.wait_for_selector(".stats"); pg.wait_for_timeout(500)
    dump=pg.evaluate(IDB_DUMP); st=pg.evaluate(STATE)
    meta=[m for m in dump["meta"] if m["key"]=="schema"][0]
    same=json.dumps(LEGACY_DATA(legacy),sort_keys=True)==json.dumps({k:st[k] for k in LEGACY_DATA(legacy)},sort_keys=True)
    check("1a Taşınan veri eski veriyle birebir aynı", same)
    check("1b IndexedDB kayıt sayıları doğru", len(dump["lessons"])==4 and len(dump["testResults"])==2 and len(dump["vocab"])==6 and len(dump["notes"])==3 and len(dump["daily"])==3, {k:len(v) for k,v in dump.items()})
    check("1c Meta: doğrulandı ve kaynak kaydedildi", meta.get("verified") is True and "ing90v2" in meta.get("migratedFrom",""), meta.get("migratedFrom"))
    check("1d Eski localStorage kopyası silinmedi", pg.evaluate("!!localStorage.getItem('ing90v2')"))
    check("1e Ayarlar taşındı (koyu tema, hız)", pg.evaluate("document.documentElement.dataset.theme")=="dark" and st["settings"]["rate"]==0.85)
    check("1f Panel taşınan ilerlemeyi gösteriyor", "4/90" in pg.locator(".stats").inner_text().replace("\n",""))
    # ---------- 2. Yenilemede ilerleme korunuyor ----------
    pg.goto(BASE+"/#ders-5"); pg.wait_for_selector("#finish"); pg.click("#finish"); pg.wait_for_timeout(700)
    pg.evaluate("location.hash='#kelimeler'"); pg.wait_for_selector(".vcard"); pg.locator("[data-rev]").first.click(); pg.wait_for_timeout(500)
    pg.reload(); pg.wait_for_timeout(800); st2=pg.evaluate(STATE); dump2=pg.evaluate(IDB_DUMP)
    check("2a Ders tamamlama yenilemeden sonra korunuyor", "5" in st2["done"] and len(dump2["lessons"])==5)
    check("2b Yeni tekrar kartları korunuyor", len(st2["srs"])>=6+10, len(st2["srs"]))
    check("2c Not defteri sırası korunuyor", st2["fav"][0][0]=="I'm on my way" and len(st2["fav"])==3)
    # ---------- 5. Migration tekrar: veri çoğalmıyor ----------
    before={k:len(v) for k,v in dump2.items()}
    for i in range(3): pg.reload(); pg.wait_for_timeout(500)
    after={k:len(v) for k,v in pg.evaluate(IDB_DUMP).items()}
    check("5a Üç yenilemede kayıt sayıları değişmedi", before==after, after)
    pg.evaluate("""async()=>{const db=await new Promise(r=>{const q=indexedDB.open('ingilizce90');q.onsuccess=()=>r(q.result)});await new Promise(r=>{const t=db.transaction('meta','readwrite');t.objectStore('meta').clear();t.oncomplete=r});db.close()}""")
    pg.reload(); pg.wait_for_timeout(800); st3=pg.evaluate(STATE)
    after2={k:len(v) for k,v in pg.evaluate(IDB_DUMP).items() if k!="meta"}
    check("5b Meta silinip taşıma yeniden tetiklenince yeni veri eski kopyayla ezilmedi", "5" in st3["done"] and after2=={k:v for k,v in before.items() if k!="meta"}, after2)
    # ---------- 4/3. Yedek: geçerli geri yükleme, bozuk ret ----------
    pg.goto(BASE+"/#araclar"); pg.wait_for_selector("#bDown"); pg.wait_for_timeout(400)
    with pg.expect_download() as d: pg.click("#bDown")
    bpath=d.value.path(); backup=json.load(open(bpath))
    check("4a Yedek sürümlü formatta", backup.get("app")=="ingilizce90" and backup.get("schemaVersion")==1 and backup["counts"]["lessons"]==5, backup.get("counts"))
    def try_import(text):
        pg.evaluate("location.hash='#bugun'"); pg.evaluate("location.hash='#araclar'"); pg.wait_for_selector("#bPaste", state="attached")
        pg.evaluate("()=>document.querySelector('#t-yedek details.plain').open=true")
        pg.fill("#bText",text); pg.click("#bPaste"); pg.wait_for_timeout(200)
        return pg.locator("#bCheck").inner_text()
    snap=json.dumps(pg.evaluate(STATE)["done"],sort_keys=True)
    bad_cases={"bozuk JSON":'{"app":"ingilizce90", "stores": {',"başka uygulama":'{"app":"baska","schemaVersion":1,"stores":{}}',
     "daha yeni şema":json.dumps({**backup,"schemaVersion":99}),"boş dosya":"   ","dizi":"[1,2,3]",
     "bütün kayıtlar geçersiz":json.dumps({**backup,"stores":{"lessons":[{"day":500,"doneAt":"x"}],"vocab":[{"id":5}]}})}
    for name,text in bad_cases.items():
        out=try_import(text); unchanged=json.dumps(pg.evaluate(STATE)["done"],sort_keys=True)==snap
        check(f"3 Reddedildi: {name}", "reddedildi" in out and pg.locator("#bApply").count()==0 and unchanged, out[:90])
    # kısmen geçersiz: geçerliler alınır, geçersizler atlanır
    mixed={**backup,"stores":{**backup["stores"],"lessons":backup["stores"]["lessons"]+[{"day":0,"doneAt":"2026-01-01"},{"day":7,"doneAt":"<script>"}]}}
    out=try_import(json.dumps(mixed)); check("3 Kısmen geçersiz yedekte geçersiz kayıtlar atlanıyor", "2 geçersiz kayıt atlanacak" in out, out[:120].replace("\n"," "))
    pg.click("#bCancel")
    # sıfırla → geri yükle
    pg.click("#bReset"); pg.click("#bReset"); pg.wait_for_timeout(800)
    empty=pg.evaluate(IDB_DUMP); check("4b Sıfırlama verileri temizledi", len(empty["lessons"])==0 and len(empty["vocab"])==0)
    pg.goto(BASE+"/#araclar"); pg.wait_for_selector("#bFile", state="attached")
    pg.set_input_files("#bFile",bpath); pg.wait_for_selector("#bApply"); pg.click("#bApply"); pg.wait_for_timeout(800)
    pg.reload(); pg.wait_for_timeout(800); st4=pg.evaluate(STATE); dump4=pg.evaluate(IDB_DUMP)
    check("4c Geçerli yedek geri yüklendi ve yenilemeden sonra duruyor", "5" in st4["done"] and len(dump4["vocab"])==backup["counts"]["vocab"] and st4["fav"]==[[n["en"],n["tr"]] for n in backup["stores"]["notes"]])
    # eski sürüm (v2) yedeği de kabul ediliyor
    out=try_import(json.dumps(legacy)); check("4d Eski sürüm (v2) yedeği tanınıyor", "eski sürüm yedeği" in out, out[:60])
    pg.click("#bApply"); pg.wait_for_timeout(700); st5=pg.evaluate(STATE)
    check("4e Eski yedek uygulandı", sorted(st5["done"])==sorted(legacy["done"]))
    pg.evaluate("location.hash='#bugun'"); pg.evaluate("location.hash='#araclar'"); pg.wait_for_selector("#bUndoRow", state="attached")
    pg.wait_for_timeout(400); pg.click("#bUndo"); pg.wait_for_timeout(700); st6=pg.evaluate(STATE)
    check("4f Geri al: önceki veri geri geldi", "5" in st6["done"])
    # ---------- 7/8. Mevcut özellikler ve konsol ----------
    for r in ["bugun","dersler","ders-1","ders-90","bolumler","bolum-7","gramer","kelimeler","konusma","konusma-otel","telaffuz","tekrar","araclar"]:
        pg.evaluate(f"location.hash='#{r}'"); pg.wait_for_timeout(250)
    pg.evaluate("location.hash='#ders-2'"); pg.wait_for_selector(".titem")
    pg.locator(".titem").nth(0).locator("[data-opt]").first.click()
    pg.evaluate("location.hash='#tekrar'"); pg.wait_for_timeout(300)
    if pg.locator("#rStart").count(): pg.click("#rStart"); pg.click("[data-show]"); pg.click("[data-g='1']")
    pg.evaluate("location.hash='#araclar'"); pg.wait_for_selector("#q"); pg.fill("#q","sorry"); pg.wait_for_timeout(200)
    check("7 Mevcut özellikler: arama, test, tekrar, bütün sayfalar açılıyor", pg.locator("#res li").count()>0)
    check("8 Konsol hatası yok (CSP ihlali dahil)", not errs, errs[:3])
    ctx.close()

    # ---------- 1g. İlk sürümün (v1) anahtarları ----------
    ctx=b.new_context(); pg=ctx.new_page(); e1=[]; pg.on("pageerror",lambda e:e1.append(str(e)))
    pg.goto(BASE+"/css/style.css"); pg.evaluate("""()=>{localStorage.setItem('ing90done',JSON.stringify({'0':true,'4':true}));localStorage.setItem('ing90notes',JSON.stringify([['Hold on','Bekle']]))}""")
    pg.goto(BASE+"/#bugun"); pg.wait_for_timeout(900); st=pg.evaluate(STATE)
    check("1g İlk sürümün (v1) işaretleri ve defteri taşındı", st["units"]=={"0":True,"4":True} and st["fav"]==[["Hold on","Bekle"]])
    ctx.close()

    # ---------- 1h. Bozuk eski kayıt silinmiyor ----------
    ctx=b.new_context(); pg=ctx.new_page()
    pg.goto(BASE+"/css/style.css"); pg.evaluate("localStorage.setItem('ing90v2','{bozuk')")
    pg.goto(BASE+"/#bugun"); pg.wait_for_timeout(900)
    check("1h Bozuk eski kayıt silinmedi ve kullanıcı uyarıldı", pg.evaluate("localStorage.getItem('ing90v2')")=="{bozuk" and "bozuk" in pg.locator("#storeNotice").inner_text())
    ctx.close()

    # ---------- 5c. İki sekme aynı anda taşıyor ----------
    ctx=b.new_context(); p0=ctx.new_page(); p0.goto(BASE+"/css/style.css"); p0.evaluate("d=>localStorage.setItem('ing90v2',JSON.stringify(d))", legacy)
    pa=ctx.new_page(); pb=ctx.new_page(); pa.goto(BASE+"/#bugun",wait_until="commit"); pb.goto(BASE+"/#bugun",wait_until="commit"); pa.wait_for_timeout(1200); pb.wait_for_timeout(300)
    dd=pa.evaluate(IDB_DUMP)
    check("5c İki sekme aynı anda açılınca veri çoğalmadı", len(dd["lessons"])==4 and len(dd["vocab"])==6 and len(dd["notes"])==3, {k:len(v) for k,v in dd.items()})
    ctx.close()

    # ---------- 6. IndexedDB yok: localStorage yedek modu ----------
    ctx=b.new_context(); pg=ctx.new_page(); e6=[]; pg.on("pageerror",lambda e:e6.append(str(e)))
    pg.goto(BASE+"/css/style.css"); pg.evaluate("d=>localStorage.setItem('ing90v2',JSON.stringify(d))", legacy)
    pg.add_init_script("Object.defineProperty(window,'indexedDB',{get(){throw new Error('engellendi')}})")
    pg.goto(BASE+"/#bugun"); pg.wait_for_selector(".stats"); pg.wait_for_timeout(400)
    note=pg.locator("#storeNotice").inner_text()
    check("6a IndexedDB yokken anlaşılır uyarı gösteriliyor", "IndexedDB kullanılamıyor" in note, note[:80])
    check("6b Yedek modda eski veri görünüyor", "4/90" in pg.locator(".stats").inner_text().replace("\n",""))
    pg.goto(BASE+"/#ders-9"); pg.wait_for_selector("#finish"); pg.click("#finish"); pg.wait_for_timeout(600); pg.reload(); pg.wait_for_timeout(700)
    check("6c Yedek modda kayıt yenilemeden sonra korunuyor", "9" in pg.evaluate(STATE)["done"])
    pg.goto(BASE+"/#araclar"); pg.wait_for_selector(".kv"); check("6d Araçlar'da depo modu gösteriliyor", "localStorage (yedek mod" in pg.locator("#bStatus").inner_text())
    # IndexedDB geri gelince: yedek moddaki değişiklik kaybolmuyor
    pg2=ctx.new_page(); pg2.goto(BASE+"/#bugun"); pg2.wait_for_timeout(1000); stb=pg2.evaluate(STATE)
    check("6e IndexedDB geri gelince yedek moddaki değişiklik korunuyor", "9" in stb["done"] and pg2.evaluate("(async()=>{const m=await import('/js/store.js');return m.storageMode()})()")=="idb")
    check("6f Yedek modda sayfa hatası yok", not e6, e6[:2])
    ctx.close()

    # ---------- 6g. Hiç depo yok (bellek modu) ----------
    ctx=b.new_context(); pg=ctx.new_page(); e7=[]; pg.on("pageerror",lambda e:e7.append(str(e)))
    pg.add_init_script("Object.defineProperty(window,'indexedDB',{get(){return undefined}});Storage.prototype.setItem=function(){throw new DOMException('quota','QuotaExceededError')}")
    pg.goto(BASE+"/#ders-3"); pg.wait_for_selector("#finish"); pg.wait_for_timeout(300)
    check("6g Hiç depo yokken uyarı var ve uygulama çalışıyor", "kaybolur" in pg.locator("#storeNotice").inner_text() and not e7, e7[:2])
    ctx.close()

    # ---------- Mobil görünüm ----------
    ctx=b.new_context(viewport={"width":390,"height":844}); pg=ctx.new_page(); pg.goto(BASE+"/#araclar"); pg.wait_for_selector(".kv")
    sw=pg.evaluate("document.documentElement.scrollWidth"); pg.locator("#t-yedek").screenshot(path="/tmp/f2-mobile.png")
    check("Mobil: Araçlar sayfası taşmıyor", sw<=391, sw)
    ctx.close(); b.close()
print("\nSONUÇ:", sum(1 for r in results if r[1]), "/", len(results), "geçti")
