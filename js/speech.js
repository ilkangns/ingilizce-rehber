// Tarayıcının Speech Synthesis sesi ve kendini kaydetme
import { state, save } from "./store.js";

let voices = [];
export const ttsOk = () => { try { return !!(window.speechSynthesis && window.SpeechSynthesisUtterance); } catch (e) { return false; } };

function loadVoices() {
  try { voices = speechSynthesis.getVoices().filter(v => /^en(-|_)/i.test(v.lang)); } catch (e) { voices = []; }
}
if (ttsOk()) { loadVoices(); try { speechSynthesis.onvoiceschanged = loadVoices; } catch (e) {} }

export function voiceList() { loadVoices(); return voices; }

function pickVoice() {
  const want = state().settings.voice;
  if (want) { const v = voices.find(v => v.name === want); if (v) return v; }
  return voices.find(v => /en-US/i.test(v.lang) && /Google|Samantha|Aria|Jenny|Guy|Natural/i.test(v.name))
      || voices.find(v => /en-US/i.test(v.lang)) || voices[0] || null;
}

// Metni oku; slow = yavaş mod
// rateMul: isteğe bağlı hız çarpanı (öğretmenin "yavaş / normal / hızlı" ayarı); verilmezse ayardaki hız
export function speak(text, slow = false, onEnd, rateMul = 1) {
  if (!ttsOk()) { onEnd && onEnd(); return false; }
  try {
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text.replace(/[↗↘]/g, ""));
    u.lang = "en-US";
    const r = Number(state().settings.rate) || 0.9;
    u.rate = Math.min(1.4, Math.max(0.5, (slow ? Math.max(0.5, r - 0.35) : r) * (Number(rateMul) || 1)));
    const v = pickVoice(); if (v) u.voice = v;
    if (onEnd) { u.onend = onEnd; u.onerror = onEnd; }
    speechSynthesis.speak(u);
    return true;
  } catch (e) { onEnd && onEnd(); return false; }
}
export function stopSpeak() { try { speechSynthesis.cancel(); } catch (e) {} }

export function setVoice(name) { state().settings.voice = name; save(); }

// Kendini kaydet: düğmeye bas, konuş, tekrar bas; kayıt hemen oynatılır
let rec = null, chunks = [], recBtn = null;
export const recOk = () => !!(navigator.mediaDevices && window.MediaRecorder);
export async function toggleRecord(btn, onMsg) {
  if (!recOk()) { onMsg && onMsg("Bu tarayıcı ses kaydını desteklemiyor."); return; }
  if (rec && rec.state === "recording") { rec.stop(); return; }
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    chunks = []; recBtn = btn;
    rec = new MediaRecorder(stream);
    rec.ondataavailable = e => chunks.push(e.data);
    rec.onstop = () => {
      stream.getTracks().forEach(t => t.stop());
      const url = URL.createObjectURL(new Blob(chunks, { type: rec.mimeType || "audio/webm" }));
      const holder = recBtn.closest("[data-rec-holder]") || recBtn.parentElement;
      let a = holder.querySelector("audio.myrec");
      if (!a) { a = document.createElement("audio"); a.className = "myrec"; a.controls = true; holder.appendChild(a); }
      a.src = url; a.play().catch(() => {});
      recBtn.classList.remove("recording"); recBtn.textContent = "Kendini kaydet";
    };
    rec.start();
    btn.classList.add("recording"); btn.textContent = "Kaydı durdur";
  } catch (e) {
    onMsg && onMsg("Mikrofona erişilemedi. Tarayıcı izin isteyince \"İzin ver\"i seç.");
  }
}
