# Faz 2 düzeltme testleri: yedek doğrulaması (bütün veri bölümleri) ve taşıma doğrulaması (history/mistakes dahil).
# Çalıştırma: proje klasöründe "python3 -m http.server 8765", sonra "BR=chromium python3 tests/faz2_duzeltme_testi.py" (BR: chromium | webkit | firefox)
import json, os
from playwright.sync_api import sync_playwright
BASE = "http://localhost:8765"
results = []
def check(name, cond, detail=""):
    results.append((name, bool(cond))); print(("PASS " if cond else "FAIL ") + name, detail if not cond else "")

legacy = {"v":2,"start":"2026-10-31","done":{"1":"2026-11-01","2":"2026-11-02","34":"2026-12-03"},
 "tests":{"1":{"pct":89,"best":89,"n":9,"date":"2026-11-01"}},
 "srs":{f"L1-{i}":{"en":f"word{i}","tr":f"kelime{i}","ok":"ok","src":"Gün 1","l":i%7,"due":"2026-12-05","good":i,"bad":1,"last":""} for i in range(5)},
 "fav":[["Hold on","Bekle"],["Take your time","Acele etme"]],"units":{"0":True},"activity":{"2026-12-01":900,"2026-12-02":600},
 "quizBest":18,"speak":{"n":2,"sum":170,"scored":2,"issues":1},"settings":{"theme":"dark","rate":0.85,"voice":""},"last":{"route":"bugun"}}
DATA_KEYS = ["done","tests","srs","fav","units","activity","quizBest","speak"]
IDB_DUMP = """async()=>{const db=await new Promise((r,j)=>{const q=indexedDB.open('ingilizce90');q.onsuccess=()=>r(q.result);q.onerror=()=>j(q.error)});
 const names=[...db.objectStoreNames];if(!names.length){db.close();return {}};const t=db.transaction(names,'readonly');const out={};
 await Promise.all(names.map(n=>new Promise(r=>{const q=t.objectStore(n).getAll();q.onsuccess=()=>{out[n]=q.result;r()}})));db.close();return out}"""
STATE = "async()=>{const m=await import('/js/store.js');return JSON.parse(JSON.stringify(m.state()))}"
MODE = "async()=>{const m=await import('/js/store.js');return m.storageMode()}"
data = lambda st: json.dumps({k: st.get(k) for k in DATA_KEYS + ["history","mistakes"]}, sort_keys=True)

def seed(pg, obj):
    pg.goto(BASE + "/css/style.css"); pg.evaluate("d=>localStorage.setItem('ing90v2',JSON.stringify(d))", obj)
def open_tools(pg):
    pg.evaluate("location.hash='#bugun'"); pg.evaluate("location.hash='#araclar'"); pg.wait_for_selector("#bPaste", state="attached")
    pg.evaluate("()=>document.querySelector('#t-yedek details.plain').open=true")
def try_import(pg, text):
    open_tools(pg); pg.fill("#bText", text); pg.click("#bPaste"); pg.wait_for_timeout(200)
    return pg.locator("#bCheck").inner_text()

with sync_playwright() as p:
    b = getattr(p, os.environ.get("BR", "chromium")).launch()
    # ================= Ana akış =================
    ctx = b.new_context(); pg = ctx.new_page(); errs = []
    pg.on("pageerror", lambda e: errs.append("pageerror: " + str(e))); pg.on("console", lambda m: errs.append(m.text) if m.type == "error" else None)
    seed(pg, legacy); pg.goto(BASE + "/#bugun"); pg.wait_for_selector(".stats"); pg.wait_for_timeout(500)
    st = pg.evaluate(STATE)
    check("Taşıma: veri eski kayıtla birebir aynı", json.dumps({k: st[k] for k in DATA_KEYS}, sort_keys=True) == json.dumps({k: legacy[k] for k in DATA_KEYS}, sort_keys=True))
    check("Eski verinin korunması: taşımadan sonra eski localStorage kopyası duruyor", json.loads(pg.evaluate("localStorage.getItem('ing90v2')")) == legacy)
    # history / mistakes yaz, yenile
    pg.evaluate("""async()=>{const m=await import('/js/store.js');const S=m.state();S.history.push({type:'shadowing',ref:'d5',durationSec:180,at:'2026-12-07T10:00:00Z'});S.mistakes.push({ruleId:'past-tense',text:'I go yesterday',corrected:'I went yesterday',at:'2026-12-07T10:01:00Z'});m.save();await m.flushNow()}""")
    pg.reload(); pg.wait_for_timeout(700); st = pg.evaluate(STATE); dump = pg.evaluate(IDB_DUMP)
    check("Yenileme: history ve mistakes kayıtları IndexedDB'den geri geldi", len(st["history"]) == 1 and st["history"][0]["type"] == "shadowing" and st["mistakes"][0]["corrected"] == "I went yesterday" and len(dump["history"]) == 1)
    pg.goto(BASE + "/#ders-7"); pg.wait_for_selector("#finish"); pg.click("#finish"); pg.wait_for_timeout(600); pg.reload(); pg.wait_for_timeout(700)
    st = pg.evaluate(STATE); check("Yenileme: ders tamamlama korunuyor", "7" in st["done"] and len(st["srs"]) >= 5 + 10)
    full = data(st)

    # ----- Geçerli yedek -----
    open_tools(pg)
    with pg.expect_download() as d: pg.click("#bDown")
    bpath = d.value.path(); backup = json.load(open(bpath))
    check("Yedek 8 veri bölümünün hepsini içeriyor", sorted(backup["stores"]) == sorted(["lessons","testResults","vocab","daily","notes","profile","history","mistakes"]) and len(backup["stores"]["history"]) == 1)

    # ----- Bozuk / eksik / boş -----
    def rejected(name, text, must):
        before = data(pg.evaluate(STATE)); before_db = pg.evaluate(IDB_DUMP)
        out = try_import(pg, text)
        ok = "reddedildi" in out and must in out and pg.locator("#bApply").count() == 0 and data(pg.evaluate(STATE)) == before and pg.evaluate(IDB_DUMP) == before_db
        check(f"Ret: {name}", ok, out[:140])
    rejected("bozuk JSON (yarım dosya)", open(bpath).read()[:300], "geçerli bir JSON değil")
    rejected("bozuk JSON (sözdizimi)", '{"app":"ingilizce90",,}', "geçerli bir JSON değil")
    rejected("stores: {} (bütün bölümler eksik)", json.dumps({**backup, "stores": {}}), "eksik veri bölümü")
    for st_name in ["lessons", "history", "mistakes", "profile"]:
        s2 = dict(backup["stores"]); del s2[st_name]
        rejected(f"eksik tek bölüm: {st_name}", json.dumps({**backup, "stores": s2}), st_name)
    rejected("bölüm dizi değil (vocab: {})", json.dumps({**backup, "stores": {**backup["stores"], "vocab": {}}}), "hatalı biçimli")
    rejected("bölüm null (notes: null)", json.dumps({**backup, "stores": {**backup["stores"], "notes": None}}), "hatalı biçimli")
    rejected("stores dizi", json.dumps({**backup, "stores": []}), "stores")
    rejected("stores yok", json.dumps({k: v for k, v in backup.items() if k != "stores"}), "stores")
    rejected("eski v2 yedeği, fav eksik", json.dumps({k: v for k, v in legacy.items() if k != "fav"}), "fav")
    hist_bad = {**backup, "stores": {**backup["stores"], "history": [{"type": "x"}]}}  # kimliksiz kayıt
    out = try_import(pg, json.dumps(hist_bad)); check("Kimliksiz history kaydı geçersiz sayılıp atlanıyor", "1 geçersiz kayıt atlanacak" in out, out[:120]); pg.click("#bCancel")

    # ----- Geçerli yedek içe aktarma -----
    pg.evaluate("""async()=>{const m=await import('/js/store.js');const S=m.state();S.done['80']='2026-12-07';S.fav.unshift(['Extra','Fazla']);m.save();await m.flushNow()}""")
    out = try_import(pg, open(bpath).read())
    check("Geçerli yedek doğrulandı, boş olarak işaretlenmedi", "Yedek doğrulandı" in out and "BOŞ" not in out and pg.locator("#bApply").inner_text() == "Geri yükle")
    pg.click("#bApply"); pg.wait_for_timeout(700)
    check("Geçerli yedek uygulandı (sonradan eklenenler gitti, yedekteki geri geldi)", data(pg.evaluate(STATE)) == full)
    pg.reload(); pg.wait_for_timeout(700)
    check("Geçerli yedek yenilemeden sonra da duruyor (history ve mistakes dahil)", data(pg.evaluate(STATE)) == full)

    # ----- Gerçekten boş yedek -----
    empty_backup = {**backup, "stores": {k: [] for k in backup["stores"]}}
    out = try_import(pg, json.dumps(empty_backup))
    check("Bölümleri tam ama kayıtsız yedek 'BOŞ' diye ayırt ediliyor", "BOŞ" in out and "ilerlemem silinsin" in pg.locator("#bApply").inner_text())
    pg.click("#bCancel"); check("Boş yedek onaylanmadan veri değişmedi", data(pg.evaluate(STATE)) == full)
    # Uygulamanın kendi ürettiği boş yedek (sıfırlanmış uygulama): profil varsayılan değerlerle dolu
    ctx2 = b.new_context(); pe = ctx2.new_page(); pe.goto(BASE + "/#araclar"); pe.wait_for_selector("#bDown")
    with pe.expect_download() as d2: pe.click("#bDown")
    real_empty = open(d2.value.path()).read(); ctx2.close()
    out = try_import(pg, real_empty)
    check("Yeni kurulumdan alınmış gerçek boş yedek de 'BOŞ' diye ayırt ediliyor", "BOŞ" in out)
    pg.click("#bApply"); pg.wait_for_timeout(700); stE = pg.evaluate(STATE)
    check("Boş yedek onaylanınca uygulandı", not stE["done"] and not stE["srs"] and not stE["history"])
    open_tools(pg); pg.wait_for_selector("#bUndoRow", state="attached"); pg.wait_for_timeout(400); pg.click("#bUndo"); pg.wait_for_timeout(700)
    check("Boş yedekten sonra 'geri al' bütün veriyi geri getirdi", data(pg.evaluate(STATE)) == full)

    # ----- Migration tekrar -----
    before = {k: len(v) for k, v in pg.evaluate(IDB_DUMP).items()}
    for i in range(3): pg.reload(); pg.wait_for_timeout(450)
    after = {k: len(v) for k, v in pg.evaluate(IDB_DUMP).items()}
    check("Taşıma tekrarı: 3 yenilemede kayıt sayıları aynı", after == before, f"{before} -> {after}")
    pg.evaluate("""async()=>{const db=await new Promise(r=>{const q=indexedDB.open('ingilizce90');q.onsuccess=()=>r(q.result)});await new Promise(r=>{const t=db.transaction('meta','readwrite');t.objectStore('meta').clear();t.oncomplete=r});db.close()}""")
    pg.reload(); pg.wait_for_timeout(800)
    _now = json.loads(data(pg.evaluate(STATE))); _full = json.loads(full)
    check("Taşıma tekrarı: meta silinince yeni veri eski kopyayla ezilmedi", _now == _full, {k: (_full[k], _now[k]) for k in _full if _full[k] != _now[k]})
    check("Konsol hatası yok", not errs, errs[:3])
    ctx.close()

    # ----- İki sekme aynı anda -----
    ctx = b.new_context(); p0 = ctx.new_page(); seed(p0, legacy)
    pa = ctx.new_page(); pb = ctx.new_page(); pa.goto(BASE + "/#bugun", wait_until="commit"); pb.goto(BASE + "/#bugun", wait_until="commit"); pa.wait_for_timeout(1300)
    dd = pa.evaluate(IDB_DUMP)
    check("Taşıma tekrarı: iki sekme aynı anda, veri çoğalmadı", len(dd["lessons"]) == 3 and len(dd["vocab"]) == 5 and len(dd["notes"]) == 2 and len([m for m in dd["meta"] if m["key"] == "schema"]) == 1)
    ctx.close()

    # ----- Doğrulama başarısız: eski veri korunuyor -----
    for target in ["lessons", "history"]:
        ctx = b.new_context(); pg = ctx.new_page(); e2 = []; pg.on("pageerror", lambda e: e2.append(str(e)))
        leg = {**legacy, "history": [{"id": 1, "type": "shadowing"}]} if target == "history" else legacy
        seed(pg, leg)
        # İlk açılışta geri okuma sırasında bu store'u bozuk döndür (yalnızca taşıma doğrulamasını etkiler)
        pg.add_init_script("""(()=>{const orig=IDBObjectStore.prototype.getAll;let n=0;IDBObjectStore.prototype.getAll=function(...a){const r=orig.apply(this,a);
          if(this.name==='%s'&&!sessionStorage.getItem('noFail')){n++;if(n===2){r.addEventListener('success',()=>{Object.defineProperty(r,'result',{value:[{day:99,doneAt:'x',id:99,type:'bozuk'}]})},{capture:true})}}return r}})()""" % target)
        pg.goto(BASE + "/#bugun"); pg.wait_for_selector(".stats"); pg.wait_for_timeout(500)
        mode = pg.evaluate(MODE); st = pg.evaluate(STATE); dump = pg.evaluate(IDB_DUMP)
        meta = [m for m in dump.get("meta", []) if m["key"] == "schema"]
        check(f"Doğrulama başarısız ({target}): uygulama yedek moda geçti ve uyardı", mode == "local" and "doğrulama başarısız" in pg.locator("#storeNotice").inner_text())
        check(f"Doğrulama başarısız ({target}): eski localStorage verisi aynen duruyor", json.loads(pg.evaluate("localStorage.getItem('ing90v2')")) == leg)
        check(f"Doğrulama başarısız ({target}): IndexedDB'de yarım veri ve taşıma kaydı kalmadı", not meta and all(len(dump.get(k, [])) == 0 for k in ["lessons", "vocab", "notes", "history"]))
        check(f"Doğrulama başarısız ({target}): kullanıcı ilerlemesi ekranda", sorted(st["done"]) == sorted(legacy["done"]))
        # Sonraki normal açılışta taşıma başarıyla yapılıyor
        pg.evaluate("sessionStorage.setItem('noFail','1')"); pg.reload(); pg.wait_for_timeout(800)
        st2 = pg.evaluate(STATE)
        check(f"Doğrulama başarısız ({target}): sonraki açılışta taşıma başarıyla tamamlandı", pg.evaluate(MODE) == "idb" and sorted(st2["done"]) == sorted(legacy["done"]) and (target != "history" or st2["history"] == [{"id": 1, "type": "shadowing"}]))
        check(f"Doğrulama başarısız ({target}): sayfa hatası yok", not e2, e2[:2])
        ctx.close()
    b.close()
print("\nSONUÇ:", sum(r[1] for r in results), "/", len(results), "geçti")
