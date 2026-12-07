// Yapay zekâ öğretmen istemcisi: konuşma metnini Worker'a gönderir, öğretmenin cevabını alır.
// API anahtarı bu dosyada ya da tarayıcıda YOKTUR; Worker'da saklanır. Ses gönderilmez, yalnızca yazıya çevrilmiş metin gider.
import { AI_ENDPOINT } from "./ai-config.js";
const KEY = "ing90.ai";

const norm = u => String(u || "").trim().replace(/\/+$/, "");
export function aiEndpoint() {
  try { const v = JSON.parse(localStorage.getItem(KEY) || "null"); if (v && typeof v.url === "string") return norm(v.url); } catch (e) {}
  return norm(AI_ENDPOINT);
}
export const aiCustom = () => { try { return !!localStorage.getItem(KEY); } catch (e) { return false; } };
// Adres kaydet: yalnızca https (yerel denemede http://localhost) kabul edilir; boş adres kaydı siler
export function setAiEndpoint(url) {
  const u = norm(url);
  try {
    if (!u) { localStorage.removeItem(KEY); return true; }
    const p = new URL(u);
    if (p.protocol !== "https:" && !/^(localhost|127\.0\.0\.1)$/.test(p.hostname)) return false;
    localStorage.setItem(KEY, JSON.stringify({ url: u }));
    return true;
  } catch (e) { return false; }
}

async function call(path, opts = {}, ms = 25000) {
  const url = aiEndpoint(); if (!url) throw Object.assign(new Error("Yapay zekâ bağlantısı kurulmamış."), { code: "no-endpoint" });
  const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), ms);
  let r;
  try { r = await fetch(url + path, { ...opts, signal: ctl.signal, credentials: "omit", referrerPolicy: "no-referrer" }); }
  catch (e) {
    throw Object.assign(new Error(e.name === "AbortError" ? "Yapay zekâ zamanında cevap vermedi." : "Yapay zekâ bağlantısına ulaşılamadı (internet bağlantısını ya da Worker adresini kontrol et)."), { code: e.name === "AbortError" ? "timeout" : "network" });
  } finally { clearTimeout(t); }
  let j = null; try { j = await r.json(); } catch (e) {}
  if (!r.ok) throw Object.assign(new Error((j && j.message) || `Bağlantı hata verdi (${r.status}).`), { code: (j && j.error) || "http-" + r.status });
  return j;
}
// Bağlantı testi: { ok, ai (anahtar tanımlı mı), model }
export const aiHealth = () => call("/health", { method: "GET" }, 8000);

// Bir sonraki öğretmen cevabı. messages: [{role:"user"|"assistant", content}], ilk mesaj öğrenciden.
export async function aiReply({ scenario, level, messages, context }) {
  let m = messages.slice(-24); if (m[0] && m[0].role === "assistant") m = m.slice(1);
  const j = await call("/chat", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ scenario, level, messages: m, context }) });
  if (!j || typeof j.reply !== "string" || !j.reply.trim()) throw Object.assign(new Error("Yapay zekâ beklenen biçimde cevap vermedi."), { code: "bad-output" });
  return j;
}
