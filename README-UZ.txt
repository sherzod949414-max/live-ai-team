LIVE AI TEAM — GEMINI BACKEND

Bu loyiha Node.js serveri bilan ishlaydi. Gemini API kaliti brauzerga yuborilmaydi; faqat serverda GEMINI_API_KEY muhit o'zgaruvchisi sifatida saqlanadi.

RENDER UCHUN:
1. ZIP ichidagi fayllarni GitHub'dagi live-ai-team repozitoriyiga yuklang. Eski fayllarni almashtiring, yangi package.json, server.js va render.yaml fayllarini ham qo'shing. public papkasidagi fayllarni aynan public/ ichiga joylang.
2. Render'da yangi Web Service yarating (eski Static Site'ni o'chirmang).
3. GitHub repozitoriyingizni tanlang.
4. Build Command: npm install
5. Start Command: npm start
6. Environment -> Add Environment Variable:
   Key: GEMINI_API_KEY
   Value: Google AI Studio'dan olingan kalit
7. Deploy qiling.

MUHIM:
- API kalitini GitHub'ga, HTML/JavaScript fayllariga yoki chatga yozmang.
- Gemini bepul limiti va hisobga berilgan ruxsatlar Google tomonidan belgilanadi.
- Render bepul Web Service uyqu holatiga o'tishi mumkin; doimiy 24/7 ishlash kafolatlanmaydi.
- Gemini API modeli: gemini-3.8-flash. Agar Google hisobingizda ushbu model mavjud bo'lmasa, server.js ichidagi model nomini Google AI Studio'dagi ruxsat etilgan modelga moslang.
