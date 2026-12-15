# sw.js içindeki önbellek listesini ve sürümünü günceller. Kod değişince çalıştır: python3 tools/sw_guncelle.py
# (sw.js ağ öncelikli çalışır: liste eski kalsa bile çevrimiçiyken her zaman en yeni dosyalar gelir.)
import glob, hashlib, os, re
os.chdir(os.path.join(os.path.dirname(__file__), ".."))
files = ["./", "index.html", "manifest.webmanifest"] + sorted(glob.glob("css/*.css") + glob.glob("js/**/*.js", recursive=True) + glob.glob("icons/*.png"))
h = hashlib.sha256()
for f in files[1:]: h.update(open(f, "rb").read())
src = open("sw.js").read()
src = re.sub(r'const VERSION = "[^"]*";', f'const VERSION = "{h.hexdigest()[:10]}";', src)
src = re.sub(r"const PRECACHE = \[[^\]]*\];", "const PRECACHE = [\n" + ",\n".join(f'  "{f}"' for f in files) + "\n];", src, flags=re.S)
open("sw.js", "w").write(src)
print(len(files), "dosya, sürüm", h.hexdigest()[:10])
