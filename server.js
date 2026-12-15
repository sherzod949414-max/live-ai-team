import express from "express";
import path from "path";
import { fileURLToPath } from "url";

const app = express();
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = process.env.PORT || 3000;

app.use(express.json({ limit: "30kb" }));
app.use(express.static(path.join(__dirname, "public")));

const roleInstructions = {
  director: "Sen LIVE AI TEAM direktorisan. Instagram akkaunt @live.00790 uchun o'sish strategiyasi tuz, ustuvor vazifalarni belgilagin va aniq reja ber.",
  videographer: "Sen LIVE AI TEAM videografisan. @live.00790 uchun Reels g'oyalari, kuchli hook, ssenariy, kadrlar rejasi va chaqiriq (CTA) tayyorla.",
  analyst: "Sen LIVE AI TEAM analitiksan. Faqat foydalanuvchi bergan raqamlar asosida tahlil qil. Raqamlar berilmagan bo'lsa, ularni o'ylab topma; qaysi statistikalar kerakligini so'ra.",
  manager: "Sen LIVE AI TEAM Instagram menejerisan. @live.00790 uchun kontent kalendari, Stories/Post/Reels rejasi, auditoriya bilan muloqot va organik o'sish tavsiyalarini ber."
};

const sleep = (ms) => new Promise(resolve => setTimeout(resolve, ms));

app.post("/api/chat", async (req, res) => {
  try {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) return res.status(503).json({ error: "Serverda GEMINI_API_KEY sozlanmagan. Render Environment bo'limiga kalit kiriting." });

    const { role, task } = req.body || {};
    if (!roleInstructions[role]) return res.status(400).json({ error: "Jamoa rolini tanlang." });
    if (typeof task !== "string" || !task.trim()) return res.status(400).json({ error: "Topshiriqni yozing." });
    if (task.length > 6000) return res.status(400).json({ error: "Topshiriq juda uzun. 6000 belgidan qisqartiring." });

    const prompt = `${roleInstructions[role]}\n\nQoidalar: Faqat o'zbek tilida, sodda va amaliy javob ber. Foydalanuvchi buyruqlarini imkon qadar bajar: strategiya, kontent reja, Reels ssenariysi, diktor matni, subtitr, hashtag va AI video promptlarini tayyorla. Agar topshiriq video yaratish bo'lsa, hozircha tayyor MP4 fayl yarata olmasligingni aniq ayt va video generator uchun sahnama-sahna prompt ber. Instagram akkauntiga kira olishingni, post/Reels joylay olishingni yoki statistikani ko'ra olishingni aytma — bular integratsiya va ruxsatlar ulanmaguncha mavjud emas. Mavjud bo'lmagan statistika yoki natijalarni to'qima. Kerakli ma'lumot yetishmasa, eng muhim bitta savolni so'ra. Javobni sarlavha va punktlar bilan tartibla.\n\nFoydalanuvchi topshirig'i:\n${task.trim()}`;

    let response;
    let data = {};
    // Gemini yuqori yuklama (429/503) qaytarsa, avtomatik ravishda bir necha marta qayta urinadi.
    for (let attempt = 0; attempt < 3; attempt++) {
      response = await fetch("https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": apiKey
        },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { temperature: 0.7, maxOutputTokens: 1400 }
        })
      });

      data = await response.json().catch(() => ({}));
      if (response.ok || ![429, 500, 502, 503, 504].includes(response.status) || attempt === 2) break;

      const retryAfter = Number(response.headers.get("retry-after"));
      const waitMs = Number.isFinite(retryAfter) && retryAfter > 0
        ? Math.min(retryAfter * 1000, 8000)
        : 1500 * (attempt + 1);
      await sleep(waitMs);
    }

    if (!response.ok) {
      const message = data?.error?.message || `Gemini xatosi: HTTP ${response.status}`;
      const busy = [429, 500, 502, 503, 504].includes(response.status);
      return res.status(busy ? 503 : 502).json({
        error: busy
          ? "Gemini serveri hozir juda band. Sayt avtomatik qayta urinib ko'rdi, ammo AI hali javob bermadi. 1-2 daqiqadan keyin qayta yuboring."
          : message
      });
    }

    const answer = data?.candidates?.[0]?.content?.parts?.map(p => p.text || "").join("").trim();
    if (!answer) return res.status(502).json({ error: "AI javob qaytarmadi. Birozdan keyin qayta urinib ko'ring." });
    res.json({ answer });
  } catch (error) {
    res.status(500).json({ error: "Serverda xatolik yuz berdi. Keyinroq qayta urinib ko'ring." });
  }
});

app.get("*", (req, res) => res.sendFile(path.join(__dirname, "public", "index.html")));
app.listen(PORT, "0.0.0.0", () => console.log(`LIVE AI TEAM server ${PORT} portda ishga tushdi`));
