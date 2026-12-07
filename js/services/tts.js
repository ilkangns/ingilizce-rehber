// Sesli yanıt servisi (Text-to-Speech) — tarayıcının speechSynthesis'i; konuşma tanımadan ayrıdır.
// Mevcut speech.js'deki ses seçimi ve hız ayarını kullanır. Ses cihazda üretilir, dışarı gönderilmez.
import { speak, stopSpeak, ttsOk } from "../speech.js";
export const ttsSupported = ttsOk;

// Metni söyler; bittiğinde (ya da hata olursa) çözülür. Ses yoksa hemen çözülür ve false döner.
export function say(text, { slow = false, rate = 1 } = {}) {
  return new Promise(resolve => {
    if (!ttsOk() || !text) return resolve(false);
    let done = false;
    const finish = () => { if (!done) { done = true; clearTimeout(guard); resolve(true); } };
    // Bazı tarayıcılar onend olayını kaçırır: metnin uzunluğuna göre bir üst süre koy
    const guard = setTimeout(finish, Math.min(30000, 2500 + text.length * (slow ? 110 : 80) / Math.min(1, rate)));
    if (!speak(text, slow, finish, rate)) { clearTimeout(guard); done = true; resolve(false); }
  });
}
export const stop = stopSpeak;
export const speaking = () => { try { return speechSynthesis.speaking; } catch (e) { return false; } };
