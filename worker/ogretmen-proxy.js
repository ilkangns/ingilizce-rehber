// İngilizce 90 Gün — yapay zekâ öğretmen bağlantısı (Cloudflare Worker)
// Görevi: tarayıcıdan gelen konuşmayı Anthropic Claude API'sine iletmek. API anahtarı YALNIZCA burada,
// Cloudflare'in gizli değişkeninde (ANTHROPIC_API_KEY) durur; sitenin koduna ve GitHub'a hiç girmez.
// Güvenlik: yalnızca izin verilen site adreslerinden istek kabul eder; öğretmen talimatını burada kurar
// (istemci talimat gönderemez, bu yüzden genel amaçlı yapay zekâ olarak kullanılamaz); mesaj sayısı, uzunluk ve
// istek sıklığı sınırlıdır. Ses buraya gelmez: yalnızca tarayıcının yazıya çevirdiği metin gelir.
//
// Ortam değişkenleri (Cloudflare panelinde: Worker > Settings > Variables and Secrets):
//   ANTHROPIC_API_KEY  (Secret, zorunlu)  Anthropic Console'dan alınan anahtar
//   ALLOWED_ORIGINS    (isteğe bağlı)     virgülle ayrılmış site adresleri; varsayılan aşağıda
//   MODEL              (isteğe bağlı)     varsayılan claude-haiku-5-5
//   RATE_PER_10MIN     (isteğe bağlı)     bir IP için 10 dakikadaki en çok istek; varsayılan 40

const DEFAULT_ORIGINS = ["https://ilkangns.github.io", "http://localhost:8765", "http://127.0.0.1:8765"];
const DEFAULT_MODEL = "claude-haiku-5-5";

export const SCENARIOS = {
  serbest: "Free conversation. Talk about anything the student wants (daily life, work, hobbies, plans, food, travel). Be a friendly conversation partner and keep it going.",
  gunluk: "Small talk as the student's friend: how they are, what they did today, routines, hobbies and weekend plans.",
  tanisma: "You are Emma, meeting the student for the first time: names, where they are from, where they live, job, family, how long they have learned English.",
  restoran: "You are a waiter in a restaurant: reservation, number of people, drinks, ordering food, side dishes, dessert, how the meal was, paying the bill.",
  alisveris: "You are a shop assistant in a clothes shop: what they are looking for, size, colour, trying on, price, a small discount, paying.",
  seyahat: "You are a hotel receptionist: booking name, number of nights, breakfast, room and Wi-Fi questions, then giving simple directions in the city.",
  is: "You are the student's colleague at work: weekend, their job and daily tasks, working hours, planning a meeting, a problem they solved.",
  ders: "You are the student's tutor practicing today's lesson. Ask the student to make short sentences with today's words, one word at a time, and to use today's phrases. Praise correct use."
};
const LEVEL_RULES = {
  1: "Student level: beginner (A1-A2). Use very short, simple sentences (about 6-12 words), only very common words, mostly present simple, present continuous and simple past. One question at a time.",
  2: "Student level: intermediate (B1). Use clear, simple sentences and common words. You may use past, future and present perfect. One question at a time.",
  3: "Student level: upper-intermediate (B2). Use natural everyday English, but stay clear. You may ask why/how questions."
};

export function systemPrompt({ scenario, level, context = {} }) {
  const words = (context.words || []).join(", "), phrases = (context.phrases || []).join(" | ");
  return [
    "You are a friendly, patient English speaking teacher for a Turkish adult who is learning English in a 90-day course. This is a spoken practice conversation.",
    "The student's messages come from speech recognition, so ignore punctuation, capitalization and small recognition mistakes. You cannot hear audio: never comment on pronunciation and never give scores or percentages.",
    LEVEL_RULES[level] || LEVEL_RULES[1],
    `Scenario: ${SCENARIOS[scenario] || SCENARIOS.serbest} Stay in this role.`,
    "Each reply: at most two short sentences, then exactly one follow-up question that keeps the conversation going. Do not use words above the student's level.",
    "Corrections: if the student's last message has a clear grammar or word-choice mistake, gently recast it in your reply (for example: 'Oh, you went to the market yesterday!') and fill the correction field; otherwise give the correction field empty strings. Ignore tiny issues and recognition noise. Never make the student feel ashamed; be encouraging.",
    "If the student says they do not understand (or 'anlamadım'): first rephrase your question in simpler English and leave tr_help empty. If they still do not understand, or the level is beginner, also give a short Turkish explanation in tr_help.",
    "If the student writes in Turkish, kindly ask them to try in English and give one simple example sentence they can say (put it in suggestion), with a short Turkish hint in tr_help.",
    words ? `Words the student has learned (use some naturally): ${words}.` : "",
    phrases ? `Useful phrases from the student's course (use when natural): ${phrases}.` : "",
    context.lesson ? `Today's lesson topic (in Turkish): ${context.lesson}.` : "",
    "If the student's first message is [START], greet them in your role and ask the first question.",
    "If the student says goodbye or wants to stop, say a short warm goodbye and set end to true.",
    "Keep the conversation on English practice; if the student asks for something unrelated or inappropriate, politely steer back to the practice.",
    "Always answer only by calling the teacher_reply tool."
  ].filter(Boolean).join("\n");
}

export const TOOL = {
  name: "teacher_reply",
  description: "The teacher's next turn in the spoken conversation.",
  input_schema: {
    type: "object",
    properties: {
      reply: { type: "string", description: "The teacher's spoken reply in English (short, level-appropriate, ends with one question unless ending)." },
      tr: { type: "string", description: "Turkish translation of reply." },
      tr_help: { type: "string", description: "Short Turkish explanation only when the student did not understand or wrote Turkish; otherwise empty string." },
      correction: {
        type: "object",
        description: "A gentle correction of the student's last message. If there is no clear mistake, use empty strings.",
        properties: { said: { type: "string" }, better: { type: "string" }, why_tr: { type: "string", description: "Short explanation in Turkish." } },
        required: ["said", "better", "why_tr"]
      },
      suggestion: { type: "string", description: "A short, simple example sentence the student could say next (English)." },
      end: { type: "boolean", description: "True only when the conversation is finished." }
    },
    required: ["reply", "tr", "tr_help", "correction", "suggestion", "end"]
  }
};

/* ---------- Doğrulama ---------- */
const clip = (s, n) => String(s ?? "").replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, n);
export function validate(body) {
  if (!body || typeof body !== "object") return "Geçersiz istek.";
  if (!Object.hasOwn(SCENARIOS, body.scenario)) return "Bilinmeyen senaryo.";
  if (![1, 2, 3].includes(body.level)) return "Geçersiz seviye.";
  const m = body.messages;
  if (!Array.isArray(m) || m.length < 1 || m.length > 40) return "Mesaj sayısı 1 ile 40 arasında olmalı.";
  for (let i = 0; i < m.length; i++) {
    const x = m[i];
    if (!x || (x.role !== "user" && x.role !== "assistant") || typeof x.content !== "string") return "Geçersiz mesaj.";
    if (x.role !== (i % 2 === 0 ? "user" : "assistant")) return "Mesajlar sırayla öğrenci ve öğretmenden olmalı.";
    if (!x.content.trim() || x.content.length > 600) return "Mesaj boş ya da çok uzun.";
  }
  if (m[m.length - 1].role !== "user") return "Son mesaj öğrenciden olmalı.";
  return null;
}
export function cleanContext(c = {}) {
  const arr = (a, n, len) => (Array.isArray(a) ? a : []).slice(0, n).map(x => clip(x, len)).filter(Boolean);
  return { words: arr(c.words, 30, 40), phrases: arr(c.phrases, 10, 90), lesson: clip(c.lesson, 140) };
}

// Uzun konuşmada son 24 mesajı gönder; ilk mesaj her zaman öğrenciden olmalı
export const trimHistory = m => { let a = m.slice(-24); if (a[0] && a[0].role === "assistant") a = a.slice(1); return a; };

/* ---------- Basit hız sınırı (bir Worker örneği içinde; en iyi çaba) ---------- */
const hits = new Map();
function limited(ip, max) {
  const now = Date.now(), win = 10 * 60 * 1000;
  const arr = (hits.get(ip) || []).filter(t => now - t < win);
  arr.push(now); hits.set(ip, arr);
  if (hits.size > 5000) hits.clear();
  return arr.length > max;
}

function json(obj, status, headers) {
  return new Response(JSON.stringify(obj), { status, headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...headers } });
}

export default {
  async fetch(req, env = {}) {
    const url = new URL(req.url), origin = req.headers.get("Origin") || "";
    const allowed = (env.ALLOWED_ORIGINS ? env.ALLOWED_ORIGINS.split(",") : DEFAULT_ORIGINS).map(s => s.trim()).filter(Boolean);
    const cors = allowed.includes(origin) ? { "Access-Control-Allow-Origin": origin, "Vary": "Origin", "Access-Control-Allow-Methods": "GET, POST, OPTIONS", "Access-Control-Allow-Headers": "Content-Type", "Access-Control-Max-Age": "86400" } : null;
    const model = env.MODEL || DEFAULT_MODEL;
    // Kurulum kontrolü: adres tarayıcıda doğrudan açılınca (Origin yok) yalnızca durum bilgisi gösterilir; anahtar asla gösterilmez
    if (url.pathname === "/health" && req.method === "GET" && !origin) return json({ ok: true, ai: !!env.ANTHROPIC_API_KEY, model }, 200, {});
    if (req.method === "OPTIONS") return new Response(null, { status: cors ? 204 : 403, headers: cors || {} });
    if (!cors) return json({ error: "origin", message: "Bu adresten gelen isteklere izin verilmiyor." }, 403, {});

    if (url.pathname === "/health" && req.method === "GET") return json({ ok: true, ai: !!env.ANTHROPIC_API_KEY, model }, 200, cors);
    if (url.pathname !== "/chat" || req.method !== "POST") return json({ error: "not-found" }, 404, cors);
    if (!env.ANTHROPIC_API_KEY) return json({ error: "no-key", message: "Sunucuda API anahtarı tanımlı değil." }, 503, cors);

    const ip = req.headers.get("CF-Connecting-IP") || "anon";
    if (limited(ip, Number(env.RATE_PER_10MIN) || 40)) return json({ error: "rate", message: "Çok sık istek gönderildi. Birkaç dakika sonra tekrar dene." }, 429, cors);

    const raw = await req.text();
    if (raw.length > 32000) return json({ error: "too-big", message: "İstek çok büyük." }, 413, cors);
    let body; try { body = JSON.parse(raw); } catch (e) { return json({ error: "bad-json", message: "Geçersiz istek." }, 400, cors); }
    const bad = validate(body);
    if (bad) return json({ error: "invalid", message: bad }, 400, cors);

    const payload = {
      model, max_tokens: 500,
      system: systemPrompt({ scenario: body.scenario, level: body.level, context: cleanContext(body.context) }),
      messages: trimHistory(body.messages).map(x => ({ role: x.role, content: clip(x.content, 600) })),
      tools: [TOOL], tool_choice: { type: "tool", name: TOOL.name }
    };
    let r;
    try {
      r = await fetch(env.ANTHROPIC_URL || "https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: { "x-api-key": env.ANTHROPIC_API_KEY, "anthropic-version": "2023-06-01", "content-type": "application/json" },
        body: JSON.stringify(payload)
      });
    } catch (e) { return json({ error: "upstream", message: "Yapay zekâ servisine ulaşılamadı." }, 502, cors); }
    if (!r.ok) {
      const code = r.status === 401 ? "bad-key" : r.status === 429 ? "upstream-rate" : r.status === 529 ? "overloaded" : "upstream";
      const msg = { "bad-key": "Sunucudaki API anahtarı geçersiz.", "upstream-rate": "Yapay zekâ servisinin kullanım sınırı doldu.", overloaded: "Yapay zekâ servisi şu an çok yoğun." }[code] || `Yapay zekâ servisi hata verdi (${r.status}).`;
      return json({ error: code, message: msg }, 502, cors);
    }
    const data = await r.json();
    const tu = (data.content || []).find(c => c.type === "tool_use" && c.name === TOOL.name);
    if (!tu || typeof tu.input?.reply !== "string" || !tu.input.reply.trim()) return json({ error: "bad-output", message: "Yapay zekâ beklenen biçimde cevap vermedi." }, 502, cors);
    const o = tu.input, c = o.correction && typeof o.correction === "object" ? o.correction : null;
    return json({
      reply: clip(o.reply, 600), tr: clip(o.tr, 600), tr_help: clip(o.tr_help, 600), suggestion: clip(o.suggestion, 200),
      correction: c && c.better ? { said: clip(c.said, 300), better: clip(c.better, 300), why_tr: clip(c.why_tr, 300) } : null,
      end: o.end === true, model
    }, 200, cors);
  }
};
