// Kural tabanlı sohbeti doğallaştıran kurallar (yapay zekâ değil):
// öğretmenin kendi cevapları ("And you?"), konuya göre ek sorular, söyleneni yansıtma, serbest sohbet konuları.
import { clean } from "./textutil.js";

/* ---------- Öğretmenin kendisi hakkındaki cevaplar ---------- */
const ME = [
  [/\bname\b/, s => `My name is ${s.script.teacherName || "Emma"}.`],
  [/\b(how are you|how's it going|how are things|how do you feel)\b/, () => "I'm great, thanks for asking!"],
  [/\b(where are you from|where do you come from|your country|nationality)\b/, () => "I'm from London, in England."],
  [/\b(where do you live|live now)\b/, () => "I live in Istanbul now. I love it here."],
  [/\b(what do you do|your job|do you work|where do you work)\b/, s => s.script.meJob || "I'm an English teacher. I love my job."],
  [/\b(free time|hobby|hobbies|like doing|for fun)\b/, () => "I love reading and walking by the sea."],
  [/\b(weekend|saturday|sunday)\b/, () => "This weekend I'm going to visit my sister."],
  [/\b(family|brother|sister|married|children|kids)\b/, () => "I have one brother. He lives in Canada."],
  [/\b(food|eat|hungry|dinner|lunch|breakfast)\b/, () => "I love Turkish food, especially kebab and baklava."],
  [/\b(how old|your age)\b/, () => "That's a secret!"],
  [/\b(movie|film|series|music|song)\b/, () => "I like old movies and jazz music."],
  [/\b(travel|trip|holiday|country|visit)\b/, () => "I love travelling. My favourite place is Cappadocia."],
  [/\b(weather|hot|cold|rain)\b/, () => "It's a lovely day here."],
  [/\b(wake up|get up|morning)\b/, () => "I usually wake up at seven."],
  [/\b(sport|football|gym)\b/, () => "I go swimming twice a week."]
];
const BACK = /\b(and you|what about you|how about you|and yourself|you too)\b\s*$/;
const ASK_YOU = /^(what|where|how|do|are|did|have|can|who|when|which|why|is|would)\b.*\byou(r)?\b/;
// Öğrenci öğretmene soru sorduysa öğretmenin cevabı; yoksa null
export function answerBack(s, said, currentQ) {
  const t = clean(said);
  const back = BACK.test(t), direct = ASK_YOU.test(t);
  if (!back && !direct) return null;
  const src = back ? (s.turnMe || clean(currentQ || "")) : t;
  for (const [re, f] of ME) if (re.test(src)) return f(s);
  return back ? "I'm good, thanks!" : "Good question! Let's keep practicing and I'll tell you later.";
}
// Sadece soru mu sordu, yoksa cevap da verdi mi? ("I'm fine, and you?" → cevap da var)
export const onlyQuestion = said => { const t = clean(said).replace(BACK, "").trim(); return !t || ASK_YOU.test(clean(said)) && !/^(i|my|i'm|yes|no)\b/.test(t); };

/* ---------- Konuya göre ek soru ---------- */
export const TOPICS = [
  { k: "football", re: /\b(football|soccer|match|galatasaray|fenerbahçe|fenerbahce|beşiktaş|besiktas)\b/, c: "Football is so exciting!", q: "Do you play football or watch it on TV?", tr: "Futbol oynar mısın yoksa televizyonda mı izlersin?", ex: "I usually watch it on TV." },
  { k: "sport", re: /\b(sport|sports|gym|running|run|swimming|swim|basketball|volleyball|fitness|tennis)\b/, c: "Sports are great for your health!", q: "How often do you do sports?", tr: "Ne sıklıkla spor yaparsın?", ex: "I go to the gym twice a week." },
  { k: "movie", re: /\b(movie|movies|film|films|series|netflix|cinema)\b/, c: "I love movies too!", q: "What's your favourite movie or series?", tr: "En sevdiğin film ya da dizi ne?", ex: "My favourite series is Friends." },
  { k: "music", re: /\b(music|song|songs|guitar|piano|singing|sing|concert)\b/, c: "Music makes life better.", q: "What kind of music do you like?", tr: "Ne tür müzik seversin?", ex: "I like pop music." },
  { k: "read", re: /\b(read|reading|book|books|novel)\b/, c: "Reading is a great hobby.", q: "What are you reading these days?", tr: "Bu aralar ne okuyorsun?", ex: "I'm reading a novel." },
  { k: "food", re: /\b(cook|cooking|kebab|pizza|pasta|baklava|eating|restaurant|food)\b/, c: "Yummy!", q: "What's your favourite food?", tr: "En sevdiğin yemek ne?", ex: "My favourite food is kebab." },
  { k: "travel", re: /\b(travel|travelling|traveling|trip|holiday|vacation|abroad)\b/, c: "Travelling is wonderful.", q: "Where do you want to travel next?", tr: "Bir sonraki seyahatinde nereye gitmek istersin?", ex: "I want to go to Italy." },
  { k: "games", re: /\b(game|games|gaming|playstation|xbox|chess)\b/, c: "Games are fun!", q: "What games do you play?", tr: "Hangi oyunları oynarsın?", ex: "I play chess and football games." },
  { k: "nature", re: /\b(walk|walking|nature|park|beach|mountain|fishing|camping|hiking)\b/, c: "Fresh air is good for you.", q: "Where do you usually go for a walk?", tr: "Genelde nerede yürüyüş yaparsın?", ex: "I walk by the river." },
  { k: "family", re: /\b(family|kids|children|wife|husband|mother|father|parents|son|daughter)\b/, c: "Family is very important.", q: "Do you spend a lot of time with your family?", tr: "Ailenle çok vakit geçirir misin?", ex: "Yes, we have dinner together every evening." },
  { k: "work", re: /\b(work|job|office|factory|company|engineer|boss|colleague|colleagues)\b/, c: "Work can be busy!", q: "What do you like most about your job?", tr: "İşinde en çok neyi seviyorsun?", ex: "I like solving problems." },
  { k: "english", re: /\b(english|learning|study|studying|lesson|lessons|course)\b/, c: "Learning English is a great idea.", q: "How do you practice English every day?", tr: "Her gün nasıl İngilizce pratik yapıyorsun?", ex: "I watch videos and practice speaking." },
  { k: "mood", re: /\b(tired|sick|ill|bad|stressed|sad|busy)\b/, c: "Oh, I'm sorry to hear that.", q: "What do you do to relax?", tr: "Rahatlamak için ne yaparsın?", ex: "I drink tea and listen to music." }
];
export function topicOf(said, used = new Set()) {
  const t = clean(said);
  return TOPICS.find(x => !used.has(x.k) && x.re.test(t)) || null;
}
export const followTurn = tp => ({ q: tp.q, tr: tp.tr, simple: tp.q, help: `Bir önceki cevabınla ilgili ek bir soru: ${tp.tr}`, ex: tp.ex, ack: ["Nice!", "Interesting!", "That's great!", "Cool!"], fu: true });

/* ---------- Söyleneni yansıtma: "I love cooking" → "You love cooking? That's great!" ---------- */
const SWAP = { i: "you", "i'm": "you're", am: "are", my: "your", me: "you", mine: "yours", myself: "yourself", "i've": "you've", "i'll": "you'll", "i'd": "you'd" };
export function reflect(said) {
  // Özgün yazımı koru (TV, Cappadocia); yalnızca zamirleri çevir
  const orig = String(said || "").replace(/[’`]/g, "'").replace(/[.,!?;:"“”()]/g, " ").split(/\s+/).filter(Boolean);
  const low = orig.map(x => x.toLowerCase());
  const at = low.findIndex(x => ["i", "i'm", "i've", "i'll"].includes(x));
  if (at < 0) return null;
  let idx = [...low.keys()].slice(at, at + 7);
  if (idx.length < 3 || /\b(and you|you|don't know|not sure)\b/.test(idx.map(i => low[i]).join(" "))) return null;
  const w = idx.map((i, k) => (low[i] === "was" && k > 0 && low[idx[k - 1]] === "i") ? "were" : (SWAP[low[i]] || orig[i]));
  return w.join(" ").replace(/^./, c => c.toUpperCase()) + "?";
}

/* ---------- Serbest sohbet: konu seçimi ve konu soruları ---------- */
export const FREE_TOPICS = {
  work: { name: "work", re: /\b(work|job|office|factory|career|company)\b/, qs: [
    ["What do you do for a living?", "Ne iş yapıyorsun?", "I'm an engineer."],
    ["What does a normal work day look like for you?", "Normal bir iş günün nasıl geçer?", "I start at eight and check the machines."],
    ["What do you like most about your job?", "İşinde en çok neyi seviyorsun?", "I like solving problems."],
    ["Is there anything difficult about your job?", "İşinde zor olan bir şey var mı?", "Sometimes the hours are long."],
    ["What was your first job?", "İlk işin neydi?", "My first job was at a construction site."]] },
  food: { name: "food", re: /\b(food|eat|eating|cook|cooking|restaurant|kitchen)\b/, qs: [
    ["What's your favourite food?", "En sevdiğin yemek ne?", "My favourite food is kebab."],
    ["Can you cook? What can you make?", "Yemek yapabilir misin? Neler yapabilirsin?", "Yes, I can make pasta and omelette."],
    ["What did you eat yesterday?", "Dün ne yedin?", "I ate chicken and rice."],
    ["Do you prefer eating at home or at a restaurant?", "Evde yemeyi mi, restoranda yemeyi mi tercih edersin?", "I prefer eating at home."],
    ["What food should a tourist try in your city?", "Bir turist senin şehrinde hangi yemeği denemeli?", "They should try künefe."]] },
  hobbies: { name: "hobbies", re: /\b(hobby|hobbies|free time|fun|sport|sports|music|movie|movies|game|games|book|books)\b/, qs: [
    ["What do you like doing in your free time?", "Boş zamanında ne yapmayı seversin?", "I like watching movies."],
    ["How often do you do it?", "Bunu ne sıklıkla yaparsın?", "I do it every weekend."],
    ["Who do you do it with?", "Bunu kiminle yaparsın?", "I do it with my friends."],
    ["Is there a new hobby you want to try?", "Denemek istediğin yeni bir hobi var mı?", "I want to try swimming."],
    ["What did you do last weekend?", "Geçen hafta sonu ne yaptın?", "I went to the cinema."]] },
  travel: { name: "travel", re: /\b(travel|trip|holiday|vacation|country|countries|city|cities)\b/, qs: [
    ["Do you like travelling?", "Seyahat etmeyi sever misin?", "Yes, I love travelling."],
    ["What's the best place you have visited?", "Gittiğin en güzel yer neresi?", "The best place I visited is Cappadocia."],
    ["How do you like to travel: by car, bus or plane?", "Nasıl seyahat etmeyi seversin: araba, otobüs ya da uçak?", "I like travelling by car."],
    ["Where do you want to go next year?", "Gelecek yıl nereye gitmek istersin?", "I want to go to Italy."],
    ["What do you always take with you on a trip?", "Seyahatte yanına hep ne alırsın?", "I always take my phone charger."]] },
  family: { name: "family", re: /\b(family|parents|mother|father|brother|sister|wife|husband|kids|children)\b/, qs: [
    ["Tell me about your family. How many people are there?", "Bana aileni anlat. Kaç kişisiniz?", "There are four people in my family."],
    ["Who are you closest to in your family?", "Ailende en yakın olduğun kişi kim?", "I'm closest to my brother."],
    ["What do you usually do together?", "Genelde birlikte ne yaparsınız?", "We have dinner together on Sundays."],
    ["Where do your parents live?", "Annenle baban nerede yaşıyor?", "They live in Hatay."],
    ["What's a nice memory with your family?", "Ailenle güzel bir anın ne?", "We went to the beach together last summer."]] },
  movies: { name: "movies and music", re: /\b(movie|movies|film|films|series|music|song|songs|cinema)\b/, qs: [
    ["What kind of movies do you like?", "Ne tür filmler seversin?", "I like action movies."],
    ["What's the last movie or series you watched?", "En son izlediğin film ya da dizi neydi?", "I watched a crime series."],
    ["Who is your favourite actor or singer?", "En sevdiğin oyuncu ya da şarkıcı kim?", "My favourite singer is Tarkan."],
    ["Do you watch series in English?", "Dizileri İngilizce izler misin?", "Yes, I watch them with subtitles."],
    ["What music do you listen to when you work?", "Çalışırken ne tür müzik dinlersin?", "I listen to relaxing music."]] }
};
Object.assign(FREE_TOPICS, {
  sports: { name: "sports", re: /\b(sport|sports|football|soccer|basketball|gym|running|swimming|match|team)\b/, qs: [
    ["Do you like sports?", "Spor sever misin?", "Yes, I like football."],
    ["Which sport do you like to watch?", "Hangi sporu izlemeyi seversin?", "I like watching football."],
    ["Do you do any sport yourself?", "Kendin spor yapıyor musun?", "I go walking every evening."],
    ["Which team do you support?", "Hangi takımı tutuyorsun?", "I support Beşiktaş."],
    ["What's the best match you have ever watched?", "İzlediğin en iyi maç hangisiydi?", "The best match was a final last year."]] },
  technology: { name: "technology", re: /\b(technology|phone|phones|computer|computers|internet|app|apps|ai|robot|robots|automation|plc)\b/, qs: [
    ["How many hours a day do you use your phone?", "Günde kaç saat telefon kullanıyorsun?", "I use my phone about three hours a day."],
    ["What app do you use the most?", "En çok hangi uygulamayı kullanıyorsun?", "I use WhatsApp the most."],
    ["Do you use technology at work?", "İşte teknoloji kullanıyor musun?", "Yes, I use a computer and machines."],
    ["Is technology making life easier or harder?", "Teknoloji hayatı kolaylaştırıyor mu, zorlaştırıyor mu?", "I think it makes life easier."],
    ["What new technology do you want to learn?", "Hangi yeni teknolojiyi öğrenmek istersin?", "I want to learn automation."]] },
  city: { name: "your city", re: /\b(city|town|home|house|neighbourhood|neighborhood|hatay|osmaniye|istanbul|ankara|adana)\b/, qs: [
    ["Where do you live?", "Nerede yaşıyorsun?", "I live in Osmaniye."],
    ["What do you like about your city?", "Şehrinde neyi seviyorsun?", "I like the food and the people."],
    ["Is there anything you don't like about it?", "Sevmediğin bir şey var mı?", "The traffic is bad."],
    ["Where should a tourist go in your city?", "Bir turist şehrinde nereye gitmeli?", "They should visit the old bazaar."],
    ["Do you live in a house or a flat?", "Müstakil evde mi, dairede mi oturuyorsun?", "I live in a flat."]] },
  plans: { name: "plans and dreams", re: /\b(plan|plans|future|dream|dreams|goal|goals|next year|tomorrow)\b/, qs: [
    ["What are your plans for this week?", "Bu haftaki planların neler?", "I'm going to start a new job."],
    ["What do you want to do next year?", "Gelecek yıl ne yapmak istiyorsun?", "I want to speak English well."],
    ["What is your biggest dream?", "En büyük hayalin ne?", "My dream is to travel around the world."],
    ["What do you need to learn for your goals?", "Hedeflerin için ne öğrenmen gerekiyor?", "I need to learn English and automation."],
    ["Where do you see yourself in five years?", "Beş yıl sonra kendini nerede görüyorsun?", "I see myself as a senior engineer."]] }
});
export const FREE_LIST = "work, food, hobbies, travel, family, movies, sports, technology, your city or plans";
// Daha özel konular önce: "movies" hem filmler hem hobiler kelimesidir, filmler seçilmeli
const TOPIC_ORDER = ["movies", "sports", "technology", "plans", "work", "food", "travel", "family", "city", "hobbies"];
export function freeTopic(said) {
  const t = clean(said);
  for (const k of TOPIC_ORDER) if (FREE_TOPICS[k].re.test(t)) return k;
  return null;
}
export const SWITCH = /\b(let's talk about|lets talk about|talk about|can we talk about|i want to talk about|how about talking about|change the topic|change topic|another topic|new topic|something else|different topic)\b/;
// "Sen seç", "fark etmez" → henüz konuşulmamış bir konu
export const SURPRISE = /\b(surprise me|you choose|you pick|anything|whatever|i don't mind|any topic|random|sen seç|fark etmez)\b/;
export const TOPIC_KEYS = () => Object.keys(FREE_TOPICS);
export const topicTurns = k => FREE_TOPICS[k].qs.map(([q, tr, ex]) => ({ q, tr, ex, simple: q, help: `Konu: ${FREE_TOPICS[k].name}. ${tr} Örnek: "${ex}"`, ack: ["Nice!", "I see.", "Interesting!", "That's great!", "Cool!"] }));
export const chooseTurn = (again) => ({ q: again ? "Great! What do you want to talk about now? You can also say \"you choose\"." : `What would you like to talk about? ${FREE_LIST[0].toUpperCase() + FREE_LIST.slice(1)}?`, tr: "Ne hakkında konuşmak istersin? İş, yemek, hobiler, seyahat, aile, filmler, spor, teknoloji, şehrin ya da planların? \"You choose\" dersen ben seçerim.", simple: `Choose a topic: ${FREE_LIST}.`, help: "Bir konu seç. Örneğin 'Let's talk about food.' de ya da 'You choose.' de.", ex: "Let's talk about food.", choose: true });
// Sohbet sırasında başka bir konudan bahsedilince: "You mentioned football. Shall we talk about sports next?"
export const offerTurn = k => ({ q: `You mentioned ${FREE_TOPICS[k].name}. Shall we talk about ${FREE_TOPICS[k].name} next?`, tr: `${FREE_TOPICS[k].name} konusundan bahsettin. Sıradaki konu bu olsun mu?`, simple: `${FREE_TOPICS[k].name}: yes or no?`, help: "Konuyu değiştirmek isteyip istemediğini soruyor. 'Yes, sure!' ya da 'No, let's continue.'", ex: "Yes, sure!", yn: true, offer: k });
export const moreTurn = () => ({ q: "Do you want to talk about another topic? You can name one or say \"you choose\".", tr: "Başka bir konu hakkında konuşmak ister misin?", simple: "Another topic? Yes or no?", help: "Başka konuya geçmek isteyip istemediğini soruyor. 'Yes, let's talk about travel.' ya da 'No, thanks.'", ex: "Yes, let's talk about travel.", yn: true, more: true });

/* ---------- Cevap çeşitliliği ---------- */
// Oturum başına tohumlu rastgele sayı (testte tekrarlanabilir, gerçek kullanımda her seferinde farklı)
export function rng(seed) { let a = (seed >>> 0) || 1; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
export const POOLS = {
  ack: ["Great!", "I see.", "Nice!", "Okay!", "Good answer!", "Cool!", "That's interesting!", "Oh, really? Nice!", "Got it.", "Sounds good!", "Wonderful!", "Thanks for telling me.", "That makes sense.", "Fantastic!", "Lovely!"],
  short: ["Good!", "Nice!", "Okay!", "Great!", "Alright!"],
  reflectTail: ["Nice!", "That's great!", "Cool!", "Interesting!", "How lovely!", "Sounds fun!"],
  repeatOk: ["Well done! I understood every word.", "Very clear! Great.", "Perfect, that was clear.", "Excellent, every word was clear.", "Great job, that was very clear!"],
  repeatAgain: ["Almost! Listen again: \"{x}\" Try one more time.", "Almost! Listen once more: \"{x}\" And try again.", "Almost there! Listen again: \"{x}\" One more try."],
  full: ["Can you say a full sentence? For example: \"{x}\"", "Try a longer answer. For example: \"{x}\"", "Can you tell me in a full sentence? Like this: \"{x}\""],
  // Sonraki soruya geçerken arada kullanılan kısa cümleler; hep kullanılmaz, soru metni değişmez
  bridge: ["Next question.", "Let me ask you something.", "Now tell me.", "I'm curious.", "Here's my next question.", "Okay, let's go on."]
};
// Son kullanılanları tekrar etmeden havuzdan seçer
export function vary(s, pool, fill) {
  const arr = POOLS[pool] || pool, rec = s.recent || (s.recent = []);
  const fresh = arr.filter(x => !rec.includes(x));
  const x = (fresh.length ? fresh : arr)[Math.floor((s.rand ? s.rand() : Math.random()) * (fresh.length ? fresh.length : arr.length))];
  rec.push(x); if (rec.length > 6) rec.shift();
  return fill !== undefined ? x.replace("{x}", fill) : x;
}
// Soruyu bazen bir bağlaçla bağlar: "Where are you from?" → "So, where are you from?"
export function bridgeQ(s, q) {
  if (!q || /^(let's|now say|say after|earlier|you said|make a sentence|tell me|i |i'm|here|good|hi|hello|hey)/i.test(q) || !/\?$/.test(q.trim())) return q;
  if ((s.rand ? s.rand() : Math.random()) > 0.3) return q;
  return `${vary(s, "bridge")} ${q}`;
}
