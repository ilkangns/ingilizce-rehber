// Konuşmayı yazıya çevirme servisi (Speech-to-Text) — tarayıcının Web Speech API'si (SpeechRecognition)
// Ses kaydı saklanmaz. Chrome ve Edge'de ses, yazıya çevrilmek için tarayıcı üreticisinin sunucusuna gönderilir;
// Safari'de Apple'ın konuşma tanıması kullanılır. Firefox bu API'yi desteklemez.
const SR = typeof window !== "undefined" ? (window.SpeechRecognition || window.webkitSpeechRecognition) : null;
export const sttSupported = () => !!SR;

// Mikrofon izninin durumu: "granted" | "denied" | "prompt" | "unknown"
export async function micPermission() {
  try {
    if (!navigator.permissions?.query) return "unknown";
    const r = await navigator.permissions.query({ name: "microphone" });
    return r.state || "unknown";
  } catch (e) { return "unknown"; }
}

const ERR = {
  "not-allowed": ["permission", "Mikrofon izni verilmedi. Adres çubuğundaki kilit ya da kamera simgesinden bu site için mikrofona izin ver, sonra tekrar dene."],
  "service-not-allowed": ["permission", "Tarayıcı konuşma tanıma hizmetine izin vermiyor. Tarayıcı ayarlarından mikrofon ve konuşma tanıma iznini kontrol et."],
  "no-speech": ["no-speech", "Ses duyamadım. Mikrofona biraz yaklaş ve net konuş."],
  "audio-capture": ["no-mic", "Mikrofon bulunamadı. Cihazında çalışan bir mikrofon olduğundan emin ol."],
  "network": ["network", "Konuşma tanıma internet bağlantısı gerektiriyor. Bağlantını kontrol et ya da cevabını yaz."],
  "language-not-supported": ["lang", "Bu tarayıcı İngilizce konuşma tanımayı desteklemiyor."]
};

// Tek bir cevabı dinler. Dönen nesne: { stop(), abort() }
// cb: onStart, onInterim(text), onResult({ text, alts }), onError({ code, kind, message }), onEnd()
let current = null;
export function listen(cb = {}, { lang = "en-US", maxMs = 15000 } = {}) {
  if (!SR) { cb.onError?.({ code: "unsupported", kind: "unsupported", message: "Bu tarayıcı konuşma tanımayı desteklemiyor." }); cb.onEnd?.(); return null; }
  if (current) try { current.abort(); } catch (e) {}
  const rec = new SR();
  rec.lang = lang; rec.interimResults = true; rec.maxAlternatives = 3; rec.continuous = false;
  let finals = [], alts = [], interim = "", failed = false, ended = false;
  const timer = setTimeout(() => { try { rec.stop(); } catch (e) {} }, maxMs);
  rec.onstart = () => cb.onStart?.();
  rec.onresult = e => {
    interim = "";
    for (let i = e.resultIndex; i < e.results.length; i++) {
      const r = e.results[i];
      if (r.isFinal) { finals.push(r[0].transcript); alts = [...r].slice(1).map(a => a.transcript); }
      else interim += r[0].transcript;
    }
    cb.onInterim?.((finals.join(" ") + " " + interim).trim());
  };
  rec.onerror = e => {
    if (e.error === "aborted") return;
    failed = true;
    const [kind, message] = ERR[e.error] || ["other", `Konuşma tanıma hatası (${e.error}). Tekrar dene ya da cevabını yaz.`];
    cb.onError?.({ code: e.error, kind, message });
  };
  rec.onend = () => {
    if (ended) return; ended = true;
    clearTimeout(timer); if (current === rec) current = null;
    const text = (finals.join(" ") || interim).trim();
    if (text) cb.onResult?.({ text, alts });
    else if (!failed) cb.onError?.({ code: "no-speech", kind: "no-speech", message: ERR["no-speech"][1] });
    cb.onEnd?.();
  };
  current = rec;
  try { rec.start(); }
  catch (e) { clearTimeout(timer); current = null; ended = true; cb.onError?.({ code: "start", kind: "other", message: "Mikrofon başlatılamadı. Biraz bekleyip tekrar dene." }); cb.onEnd?.(); return null; }
  return { stop: () => { try { rec.stop(); } catch (e) {} }, abort: () => { try { rec.abort(); } catch (e) {} } };
}
export function stopListening() { if (current) try { current.abort(); } catch (e) {} current = null; }
