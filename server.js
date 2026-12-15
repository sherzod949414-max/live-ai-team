import express from "express";
import path from "path";
import { randomUUID } from "crypto";
import { fileURLToPath } from "url";

const app = express();
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = process.env.PORT || 3000;
app.use(express.json({ limit: "30kb" }));
app.use(express.static(path.join(__dirname, "public")));

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
const jobs = new Map();
const agents = [
  { id: "videographer", name: "Videograf", instruction: "Reels g'oyalari, kuchli hook, sahnama-sahna ssenariy, diktor matni, subtitr va video generator promptlarini tayyorla." },
  { id: "analyst", name: "Analitik", instruction: "Auditoriya, maqsad, kontent strategiyasi va o'lchash mezonlarini tahlil qil. Haqiqiy statistika berilmagan bo'lsa, raqamlarni to'qima." },
  { id: "manager", name: "Instagram menejeri", instruction: "Kontent jadvali, caption, CTA, hashtaglar, Stories va auditoriya bilan muloqot rejasini tayyorla." }
];

async function askGemini(prompt, maxTokens = 1300) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new Error("Serverda GEMINI_API_KEY sozlanmagan.");
  let response, data = {};
  for (let attempt = 0; attempt < 3; attempt++) {
    response = await fetch("https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
      body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }], generationConfig: { temperature: 0.7, maxOutputTokens: maxTokens } })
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

const commonRules = "Faqat o'zbek tilida, sodda va amaliy yoz. @live.00790 sahifasining umumiy yo'nalishi: sun'iy intellekt, IT, ta'lim, biznes, ko'ngilochar AI videolar, foydali ilovalar va AI yordamida avtomatlashtirish. Foydalanuvchidan alohida savol so'rama; ma'lumot yetishmasa, aniq taxmin qilmasdan, mavjud ma'lumot bilan eng yaxshi natijani tayyorla. Instagramga kira olishingni, post joylay olishingni, statistikani ko'ra olishingni yoki MP4 yaratganingni da'vo qilma. Isbotsiz raqam va faktlarni to'qima.";

async function runTeam(job) {
  try {
    job.status = "working";
    job.steps.director = { status: "working", detail: "Buyruqni tahlil qilib, vazifalarni taqsimlamoqda..." };
    const brief = await askGemini(`Sen LIVE AI TEAM direktorisan. Foydalanuvchi buyruğini tahlil qil va uni quyidagi uch mutaxassis uchun aniq, bir-birini to'ldiradigan vazifalarga ajrat. Yakunda umumiy maqsad va sifat talablarini yoz. Mutaxassislardan foydalanuvchiga savol berishni so'rama.\n\n${commonRules}\n\nBUYRUQ:\n${job.task}\n\nTaqsimot: Videograf, Analitik, Instagram menejeri.`, 900);
    job.brief = brief;
    job.steps.director = { status: "done", detail: "Vazifalar taqsimlandi.", result: brief };

    const specialistResults = await Promise.all(agents.map(async agent => {
      job.steps[agent.id] = { status: "working", detail: "Vazifani bajarmoqda..." };
      try {
        const result = await askGemini(`Sen LIVE AI TEAM jamoasining ${agent.name} mutaxassisisan.\n\n${commonRules}\n\nDIREKTOR TOPSHIRIG'I:\n${brief}\n\nFOYDALANUVCHINING ASL BUYRUG'I:\n${job.task}\n\nSENING MUTAXASSISLIK VAZIFANG:\n${agent.instruction}\n\nFaqat o'z vazifang bo'yicha tayyor, amalda ishlatish mumkin bo'lgan natija ber. Boshqa mutaxassis ishini takrorlama.`, 1300);
        job.steps[agent.id] = { status: "done", detail: "Ish yakunlandi.", result };
        return { name: agent.name, result };
      } catch (error) {
        job.steps[agent.id] = { status: "error", detail: error.message };
        return { name: agent.name, error: error.message };
      }
    }));

    job.steps.final = { status: "working", detail: "Direktor mutaxassislar natijalarini birlashtirmoqda..." };
    const final = await askGemini(`Sen LIVE AI TEAM direktorisan. Quyidagi mutaxassislar natijalarini tekshir, takrorlarni olib tashla va foydalanuvchiga yagona, tartibli, bajarishga tayyor yakuniy javob ber. Qaysi ish bajarilmagan yoki integratsiya talab qilishini ochiq ayt. Hech qachon bajarilmagan ishni bajarildi deb ko'rsatma.\n\n${commonRules}\n\nASL BUYRUQ:\n${job.task}\n\nDIREKTOR REJASI:\n${brief}\n\nMUTAXASSISLAR NATIJALARI:\n${specialistResults.map(x => `### ${x.name}\n${x.result || x.error}`).join("\n\n")}\n\nYakuniy hisobotni o'zbek tilida yoz.`, 1800);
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
  const { task } = req.body || {};
  if (typeof task !== "string" || !task.trim()) return res.status(400).json({ error: "Direktorga buyruq yozing." });
  if (task.length > 6000) return res.status(400).json({ error: "Buyruq juda uzun. 6000 belgidan qisqartiring." });
  if (!process.env.GEMINI_API_KEY) return res.status(503).json({ error: "Serverda GEMINI_API_KEY sozlanmagan." });
  const job = { id: randomUUID(), task: task.trim(), status: "queued", createdAt: Date.now(), steps: {
    director: { status: "queued", detail: "Direktor buyruqni qabul qildi." },
    videographer: { status: "queued", detail: "Direktor vazifasini kutmoqda." },
    analyst: { status: "queued", detail: "Direktor vazifasini kutmoqda." },
    manager: { status: "queued", detail: "Direktor vazifasini kutmoqda." },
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
