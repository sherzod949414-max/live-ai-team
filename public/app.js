const roleButtons = [...document.querySelectorAll(".role")];
const taskEl = document.getElementById("task");
const sendBtn = document.getElementById("send");
const statusEl = document.getElementById("status");
const answerEl = document.getElementById("answer");
const commandButtons = [...document.querySelectorAll(".command")];
let selectedRole = "director";

commandButtons.forEach(button => button.addEventListener("click", () => {
  taskEl.value = button.dataset.command;
  taskEl.focus();
  statusEl.textContent = "Buyruq tayyor. Yuborish tugmasini bosing.";
}));

roleButtons.forEach(button => button.addEventListener("click", () => {
  selectedRole = button.dataset.role;
  roleButtons.forEach(b => b.classList.toggle("active", b === button));
}));

sendBtn.addEventListener("click", async () => {
  const task = taskEl.value.trim();
  if (!task) {
    statusEl.textContent = "Avval topshiriqni yozing.";
    taskEl.focus();
    return;
  }
  sendBtn.disabled = true;
  sendBtn.textContent = "AI javob tayyorlamoqda...";
  statusEl.textContent = "Iltimos, biroz kuting.";
  answerEl.textContent = "";
  try {
    const response = await fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ role: selectedRole, task })
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || "So‘rov bajarilmadi.");
    answerEl.textContent = data.answer;
    statusEl.textContent = "Javob tayyor.";
  } catch (error) {
    answerEl.textContent = "Javob olinmadi.";
    statusEl.textContent = error.message || "Internet yoki server bilan muammo.";
  } finally {
    sendBtn.disabled = false;
    sendBtn.textContent = "Buyruqni bajarish";
  }
});