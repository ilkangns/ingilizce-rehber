// Test için: GERÇEK worker kodunu yerelde çalıştırır; yalnızca Anthropic API'si sahte bir sunucuyla taklit edilir.
// node tests/worker_yerel_sunucu.mjs  → 8787: anahtarlı Worker, 8789: anahtarsız Worker, 8788: sahte Anthropic
import http from "node:http";
import W from "../worker/ogretmen-proxy.js";
const calls = [];
// Sahte Anthropic: senaryoya ve son mesaja göre basit ama gerçekçi bir öğretmen cevabı üretir
http.createServer(async (req, res) => {
  let b = ""; for await (const c of req) b += c;
  const body = JSON.parse(b), last = body.messages.at(-1).content, low = last.toLowerCase();
  calls.push({ key: req.headers["x-api-key"], body });
  let o = { reply: "", tr: "", tr_help: "", correction: { said: "", better: "", why_tr: "" }, suggestion: "", end: false };
  if (last === "[START]") o = { ...o, reply: body.system.includes("You are Emma") ? "Hi! I'm Emma. What's your name?" : "Hello! How are you today?", tr: "Merhaba! Adın ne?", suggestion: "My name is Hasan." };
  else if (/go to market yesterday/.test(low)) o = { ...o, reply: "Oh, you went to the market yesterday! What did you buy?", tr: "Dün pazara gittin! Ne aldın?", correction: { said: last, better: "I went to the market yesterday.", why_tr: "Dün dediğin için geçmiş zaman: went." }, suggestion: "I bought some apples." };
  else if (/don't understand|anlamad/.test(low)) o = { ...o, reply: "No problem. What is your name?", tr: "Sorun değil. Adın ne?", tr_help: "Adını soruyor. 'My name is …' diyebilirsin.", suggestion: "My name is Hasan." };
  else if (/[çğışöü]/.test(low)) o = { ...o, reply: "Let's try in English! You can say: I like football.", tr: "İngilizce deneyelim!", tr_help: "İngilizce söylemeyi dene.", suggestion: "I like football." };
  else if (/\bbye\b/.test(low)) o = { ...o, reply: "Goodbye! See you next time!", tr: "Hoşça kal!", end: true };
  else o = { ...o, reply: `I understand: "${last.slice(0, 40)}". Tell me more. Why?`, tr: "Anladım. Biraz daha anlat. Neden?", suggestion: "Because it is fun." };
  res.writeHead(200, { "content-type": "application/json" });
  res.end(JSON.stringify({ content: [{ type: "tool_use", name: "teacher_reply", input: o }] }));
}).listen(8788);
const serve = (port, env) => http.createServer(async (req, res) => {
  if (req.url === "/__calls") { res.writeHead(200, { "content-type": "application/json" }); return res.end(JSON.stringify(calls)); }
  let b = ""; for await (const c of req) b += c;
  const r = await W.fetch(new Request("https://x.workers.dev" + req.url, { method: req.method, headers: req.headers, body: ["GET", "HEAD", "OPTIONS"].includes(req.method) ? undefined : b }), env);
  res.writeHead(r.status, Object.fromEntries(r.headers)); res.end(await r.text());
}).listen(port);
serve(8787, { ANTHROPIC_API_KEY: "yerel-test-anahtari", ANTHROPIC_URL: "http://localhost:8788/v1/messages", RATE_PER_10MIN: "500" });
serve(8789, { ANTHROPIC_URL: "http://localhost:8788/v1/messages" });
console.log("hazır");
