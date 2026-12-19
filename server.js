import express from "express";
import path from "path";
import { randomUUID } from "crypto";
import { fileURLToPath } from "url";

const app = express();
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = process.env.PORT || 3000;
app.use(express.json({ limit: "12mb" }));
app.use(express.static(path.join(__dirname, "public")));

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
const jobs = new Map();
const agents = [
  { id: "charts", name: "Grafik tahlilchisi", instruction: "OHLC narx ma'lumotlari yoki grafikdan trend, support/resistance, market structure, candlestick va indikatorlarni tahlil qil. Ma'lumot bo'lmasa, narx darajalarini to'qima." },
  { id: "timeframes", name: "Timeframe kuzatuvchisi", instruction: "M1, M5, M15, M30, H1, H4, D1 va W1 kontekstlarini solishtir; yuqori va past timeframe mosligini bahola. Yetishmagan timeframe ma'lumotini aniq ko'rsat." },
  { id: "news", name: "Yangiliklar tahlilchisi", instruction: "Faqat taqdim etilgan yangiliklar va iqtisodiy kalendar ma'lumotlarini bahola; sana, manba va ta'sir darajasini ajrat. Internetga real vaqt ulanishi bo'lmasa, yangiliklarni tekshirdim deb da'vo qilma." },
  { id: "signals", name: "Signal va sessiya mutaxassisi", instruction: "Shartli BUY/SELL/WAIT ssenariylarini, tasdiqlash shartlarini, entry zonasi, invalidation, SL va TP mantiqini yoz. Jonli kotirovka bo'lmasa, aniq joriy entry narxini bermagin." },
  { id: "instruments", name: "Instrumentlar tahlilchisi", instruction: "Forex, metallar, energiya, indekslar, aksiyalar va kripto aktivlarini toifalab, likvidlik, spread va savdo soatlari xavflarini bahola. Brokerda mavjud bo'lmagan symbolni mavjud deb ko'rsatma." },
  { id: "mt5", name: "MT5 mutaxassisi", instruction: "AMarkets MT5 symbol nomlari, suffixlar, timeframe va ma'lumot ko'prigi talablarini tekshir. Android ilovasi mustaqil ravishda serverga barcha chartlarni uzatadi deb aytma." },
  { id: "risk", name: "Risk va hisob-kitob mutaxassisi", instruction: "Risk/reward, pozitsiya hajmi uchun formula, SL masofasi, spread va ehtimoliy zarar hisobini tushuntir. Hisob balansi va contract specification bo'lmasa, lot hajmini taxmin qilma." },
  { id: "research", name: "Statistika va strategiya tadqiqotchisi", instruction: "Strategiya gipotezasi, backtest, out-of-sample, win rate, expectancy, drawdown va statistik ahamiyatni bahola. Sinovsiz strategiyani foydali deb e'lon qilma." }
];

async function askGemini(prompt, maxTokens = 1300, image = null) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new Error("Serverda GEMINI_API_KEY sozlanmagan.");
  let response, data = {};
  for (let attempt = 0; attempt < 3; attempt++) {
    const parts = [{ text: prompt }];
    if (image?.data && image?.mimeType) parts.push({ inlineData: { mimeType: image.mimeType, data: image.data } });
    response = await fetch("https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
      body: JSON.stringify({ contents: [{ parts }], generationConfig: { temperature: 0.4, maxOutputTokens: maxTokens } })
    });
    data = await response.json().catch(() => ({}));
    if (response.ok || ![429, 500, 502, 503, 504].includes(response.status) || attempt === 2) break;
    const retryAfter = Number(response.headers.get("retry-after"));
    await sleep(Number.isFinite(retryAfter) && retryAfter > 0 ? Math.min(retryAfter * 1000, 8000) : 1500 * (attempt + 1));
  }
  if (!response.ok) throw new Error(data?.error?.message || `Gemini xatosi: HTTP ${response.status}`);
  const answer = data?.candidates?.[0]?.content?.parts?.map(p => p.text || "").join("").trim();
  if (!answer) throw new Error("AI javob qaytarmadi.");
  return answer;
}

const commonRules = "Faqat o'zbek tilida, sodda va amaliy yoz. Loyiha: AMarkets MT5 uchun bozor tahlili va signal yordamchi AI jamoasi. Foydalanuvchi barcha instrumentlarni qamrab olishni xohlaydi. Jonli kotirovka, chart, iqtisodiy kalendar yoki yangiliklar serverga ulanmagan bo'lsa, ularni tekshirdim deb da'vo qilma; joriy narx, entry, SL/TP yoki yangilikni to'qima. Ma'lumot manbasi va vaqt tamg'asini ko'rsat; ma'lumot yo'q bo'lsa, WAIT/MA'LUMOT KERAK holatini ber. Signal foyda kafolati emas. Avtomatik order ochish/yopish taqiqlangan; faqat tahlil va demo sinov. Login, parol, investor paroli yoki API kalitini so'rama. Har bir xulosada taxmin, tasdiqlash sharti va bekor bo'lish darajasini ajrat.";

async function runTeam(job) {
  try {
    job.status = "working";
    job.steps.director = { status: "working", detail: "Buyruqni tahlil qilib, vazifalarni taqsimlamoqda..." };
    const brief = await askGemini(`Sen LIVE AI TEAM direktorisan. Foydalanuvchi buyruğini tahlil qil va uni bozor tahlili bo'yicha mutaxassislarga aniq, bir-birini to'ldiradigan vazifalarga ajrat. Yakunda umumiy maqsad va sifat talablarini yoz. Mutaxassislardan foydalanuvchiga savol berishni so'rama.\n\n${commonRules}\n\nBUYRUQ:\n${job.task}\n\nTaqsimot: Grafik tahlilchisi, Timeframe kuzatuvchisi, Yangiliklar tahlilchisi, Signal va sessiya mutaxassisi, Instrumentlar tahlilchisi, MT5 mutaxassisi, Risk mutaxassisi, Statistika tadqiqotchisi.`, 900, job.image);
    job.brief = brief;
    job.steps.director = { status: "done", detail: "Vazifalar taqsimlandi.", result: brief };

    const specialistResults = await Promise.all(agents.map(async agent => {
      job.steps[agent.id] = { status: "working", detail: "Vazifani bajarmoqda..." };
      try {
        const result = await askGemini(`Sen LIVE AI TEAM jamoasining ${agent.name} mutaxassisisan.\n\n${commonRules}\n\nDIREKTOR TOPSHIRIG'I:\n${brief}\n\nFOYDALANUVCHINING ASL BUYRUG'I:\n${job.task}\n\nSENING MUTAXASSISLIK VAZIFANG:\n${agent.instruction}\n\nFaqat o'z vazifang bo'yicha tayyor, amalda ishlatish mumkin bo'lgan natija ber. Boshqa mutaxassis ishini takrorlama.`, 1300, job.image);
        job.steps[agent.id] = { status: "done", detail: "Ish yakunlandi.", result };
        return { name: agent.name, result };
      } catch (error) {
        job.steps[agent.id] = { status: "error", detail: error.message };
        return { name: agent.name, error: error.message };
      }
    }));

    job.steps.final = { status: "working", detail: "Direktor mutaxassislar natijalarini birlashtirmoqda..." };
    const final = await askGemini(`Sen LIVE AI TEAM direktorisan. Quyidagi mutaxassislar natijalarini tekshir, takrorlarni olib tashla va foydalanuvchiga yagona, tartibli, bajarishga tayyor yakuniy javob ber. Qaysi ish bajarilmagan yoki integratsiya talab qilishini ochiq ayt. Hech qachon bajarilmagan ishni bajarildi deb ko'rsatma.\n\n${commonRules}\n\nASL BUYRUQ:\n${job.task}\n\nDIREKTOR REJASI:\n${brief}\n\nMUTAXASSISLAR NATIJALARI:\n${specialistResults.map(x => `### ${x.name}\n${x.result || x.error}`).join("\n\n")}\n\nYakuniy hisobotni o'zbek tilida yoz.`, 1800, job.image);
    job.final = final;
    job.steps.final = { status: "done", detail: "Yakuniy hisobot tayyor.", result: final };
    job.status = "done";
  } catch (error) {
    job.status = "error";
    job.error = error.message || "Jamoa ishida xatolik yuz berdi.";
    if (job.steps.final?.status === "working") job.steps.final = { status: "error", detail: job.error };
    else if (job.steps.director?.status === "working") job.steps.director = { status: "error", detail: job.error };
  }
}

app.post("/api/team/start", (req, res) => {
  const { task, imageData, imageMime } = req.body || {};
  if (typeof task !== "string" || !task.trim()) return res.status(400).json({ error: "Direktorga buyruq yozing." });
  if (imageData && (!["image/jpeg","image/png","image/webp"].includes(imageMime) || typeof imageData !== "string" || imageData.length > 10_000_000)) return res.status(400).json({ error: "Rasm JPEG, PNG yoki WEBP bo‘lsin va 7 MB dan oshmasin." });
  if (task.length > 6000) return res.status(400).json({ error: "Buyruq juda uzun. 6000 belgidan qisqartiring." });
  if (!process.env.GEMINI_API_KEY) return res.status(503).json({ error: "Serverda GEMINI_API_KEY sozlanmagan." });
  const job = { id: randomUUID(), task: task.trim(), image: imageData ? { data: imageData, mimeType: imageMime } : null, status: "queued", createdAt: Date.now(), steps: {
    director: { status: "queued", detail: "Direktor buyruqni qabul qildi." },
    charts: { status: "queued", detail: "Direktor vazifasini kutmoqda." },
    timeframes: { status: "queued", detail: "Direktor vazifasini kutmoqda." },
    news: { status: "queued", detail: "Direktor vazifasini kutmoqda." },
    signals: { status: "queued", detail: "Direktor vazifasini kutmoqda." },
    instruments: { status: "queued", detail: "Direktor vazifasini kutmoqda." },
    mt5: { status: "queued", detail: "Direktor vazifasini kutmoqda." },
    risk: { status: "queued", detail: "Direktor vazifasini kutmoqda." },
    research: { status: "queued", detail: "Direktor vazifasini kutmoqda." },
    final: { status: "queued", detail: "Mutaxassislar ishini kutmoqda." }
  }};
  jobs.set(job.id, job);
  for (const [id, item] of jobs) if (Date.now() - item.createdAt > 6 * 60 * 60 * 1000) jobs.delete(id);
  res.json({ jobId: job.id });
  runTeam(job);
});

app.get("/api/team/status/:id", (req, res) => {
  const job = jobs.get(req.params.id);
  if (!job) return res.status(404).json({ error: "Buyruq topilmadi yoki server qayta ishga tushgan. Buyruqni qayta yuboring." });
  res.json({ id: job.id, status: job.status, steps: job.steps, final: job.final || null, error: job.error || null });
});

app.get("*", (req, res) => res.sendFile(path.join(__dirname, "public", "index.html")));
app.listen(PORT, "0.0.0.0", () => console.log(`LIVE AI TEAM server ${PORT} portda ishga tushdi`));
