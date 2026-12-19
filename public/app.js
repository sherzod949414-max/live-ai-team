const taskEl = document.getElementById("task");
const imageEl = document.getElementById("chartImage");
const sendBtn = document.getElementById("send");
const statusEl = document.getElementById("status");
const answerEl = document.getElementById("answer");
const progressEl = document.getElementById("teamProgress");
const commandButtons = [...document.querySelectorAll(".command")];
let activeJob = null;
let pollTimer = null;

commandButtons.forEach(button => button.addEventListener("click", () => {
  taskEl.value = button.dataset.command;
  taskEl.focus();
  statusEl.textContent = "Buyruq tayyor. Direktorга yuborishingiz mumkin.";
}));

const labels = [
  ["director", "Direktor"],
  ["charts", "Grafik tahlilchisi"],
  ["timeframes", "Timeframe kuzatuvchisi"],
  ["news", "Yangiliklar tahlilchisi"],
  ["signals", "Signal va sessiya mutaxassisi"],
  ["instruments", "Instrumentlar tahlilchisi"],
  ["mt5", "MT5 mutaxassisi"],
  ["risk", "Risk va hisob-kitob mutaxassisi"],
  ["research", "Statistika tadqiqotchisi"],
  ["final", "Yakuniy hisobot"]
];
const statusLabels = { queued: "Navbatda", working: "Ishlamoqda…", done: "Bajarildi", error: "Xatolik" };

function renderProgress(steps = {}) {
  progressEl.innerHTML = "";
  labels.forEach(([key, label]) => {
    const item = steps[key] || { status: "queued", detail: "Kutilmoqda" };
    const card = document.createElement("article");
    card.className = "step " + item.status;
    const heading = document.createElement("b");
    heading.textContent = label;
    const state = document.createElement("span");
    state.textContent = statusLabels[item.status] || item.status;
    const detail = document.createElement("p");
    detail.textContent = item.detail || "";
    card.append(heading, state, detail);
    if (item.result) {
      const result = document.createElement("details");
      const summary = document.createElement("summary");
      summary.textContent = "Mutaxassis natijasini ko‘rish";
      const content = document.createElement("pre");
      content.textContent = item.result;
      result.append(summary, content);
      card.append(result);
    }
    progressEl.append(card);
  });
}

async function pollJob(jobId) {
  try {
    const response = await fetch("/api/team/status/" + encodeURIComponent(jobId));
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || "Holatni olishda xatolik.");
    renderProgress(data.steps);
    if (data.final) answerEl.textContent = data.final;
    if (data.status === "done") {
      statusEl.textContent = "Jamoa ishni yakunladi. Direktor hisoboti tayyor.";
      finish();
      return;
    }
    if (data.status === "error") {
      statusEl.textContent = data.error || "Jamoa ishida xatolik yuz berdi.";
      finish();
      return;
    }
    pollTimer = setTimeout(() => pollJob(jobId), 1800);
  } catch (error) {
    statusEl.textContent = error.message || "Jamoa holatini tekshirib bo‘lmadi.";
    finish();
  }
}

function finish() {
  if (pollTimer) clearTimeout(pollTimer);
  sendBtn.disabled = false;
  sendBtn.textContent = "Yana buyruq berish";
  activeJob = null;
}

sendBtn.addEventListener("click", async () => {
  const task = taskEl.value.trim();
  if (!task) {
    statusEl.textContent = "Avval Direktorga buyruq yozing.";
    taskEl.focus();
    return;
  }
  if (activeJob) return;
  sendBtn.disabled = true;
  sendBtn.textContent = "Direktor buyruqni qabul qilmoqda…";
  statusEl.textContent = "Direktor jamoani ishga tushirmoqda.";
  answerEl.textContent = "Jamoa ishlamoqda. Mutaxassislar natijalari jarayon davomida ko‘rinadi.";
  try {
    let imageData = null;
    let imageMime = null;
    const file = imageEl?.files?.[0];
    if (file) {
      if (file.size > 7 * 1024 * 1024) throw new Error("Rasm 7 MB dan kichik bo‘lishi kerak.");
      imageMime = file.type;
      imageData = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result).split(",")[1]);
        reader.onerror = () => reject(new Error("Rasmni o‘qib bo‘lmadi."));
        reader.readAsDataURL(file);
      });
    }
    const response = await fetch("/api/team/start", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ task, imageData, imageMime })
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || "Buyruq yuborilmadi.");
    activeJob = data.jobId;
    statusEl.textContent = "Buyruq qabul qilindi. Direktor vazifalarni taqsimlamoqda.";
    pollJob(activeJob);
  } catch (error) {
    statusEl.textContent = error.message || "Server bilan bog‘lanib bo‘lmadi.";
    finish();
  }
});
renderProgress();
