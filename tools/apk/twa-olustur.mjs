// İngilizce 90 Gün — Android uygulama projesi üretici (Trusted Web Activity, Bubblewrap ile)
// Uygulama, telefondaki Chrome'u kullanarak https://ilkangns.github.io/ingilizce-rehber/ adresini tam ekran açar.
// Mikrofon, ses ve kayıtlı ilerleme Chrome'daki gibi çalışır; site güncellenince uygulama da güncellenmiş olur.
// Kullanım: node twa-olustur.mjs <çıktı klasörü>   (ortam: ICON_BASE, VERSION_CODE, VERSION_NAME)
import { TwaManifest, TwaGenerator, ConsoleLog } from "@bubblewrap/core";
import fs from "node:fs";
import path from "node:path";

const SITE = "https://ilkangns.github.io/ingilizce-rehber/";
const out = path.resolve(process.argv[2] || "twa");
// Simgeler bu adresten indirilir (varsayılan canlı site; CI'da ilgili dalın raw.githubusercontent adresi)
const ICON_BASE = process.env.ICON_BASE || SITE;
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "../..");
const wm = JSON.parse(fs.readFileSync(path.join(root, "manifest.webmanifest"), "utf8"));

const twa = TwaManifest.fromWebManifestJson(new URL("manifest.webmanifest", ICON_BASE), wm);
// Kısayollar (simgeye uzun basınca): adresleri canlı siteye bağla
twa.shortcuts.forEach(sc => { sc.url = SITE + new URL(sc.url).hash; });
twa.packageId = "io.github.ilkangns.ingilizce90";
twa.host = "ilkangns.github.io";
twa.startUrl = "/ingilizce-rehber/";
twa.fullScopeUrl = new URL(SITE);
twa.webManifestUrl = new URL("manifest.webmanifest", ICON_BASE); // yalnızca üretim sırasında okunur
twa.name = "İngilizce 90 Gün";
twa.launcherName = "İngilizce 90";
twa.display = "standalone";
twa.orientation = "default";
twa.fallbackType = "customtabs";
twa.enableNotifications = false;
twa.appVersionCode = Number(process.env.VERSION_CODE || 1);
twa.appVersionName = process.env.VERSION_NAME || "1.0.0";
twa.signingKey = { path: "./android.keystore", alias: "ing90" };

fs.mkdirSync(out, { recursive: true });
await new TwaGenerator().createTwaProject(out, twa, new ConsoleLog("twa"));
fs.writeFileSync(path.join(out, "twa-manifest.json"), JSON.stringify(twa.toJson(), null, 2));
console.log("Android projesi hazır:", out, "| paket:", twa.packageId, "| sürüm:", twa.appVersionName, `(${twa.appVersionCode})`);
