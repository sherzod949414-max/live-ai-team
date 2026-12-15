let selectedRole = "Direktor";
document.querySelectorAll(".role").forEach(button => button.addEventListener("click", () => {
  document.querySelectorAll(".role").forEach(b => b.classList.remove("active"));
  button.classList.add("active"); selectedRole = button.dataset.role;
}));
document.getElementById("copy").addEventListener("click", async () => {
  const task = document.getElementById("task").value.trim();
  const prompt = `LIVE AI TEAM / ${selectedRole}\nInstagram: @live.00790\nMaqsad: obunachilarni ko‘paytirish.\nTopshiriq: ${task || "Instagram uchun foydali kontent g‘oyasi ber."}\nAniq, amaliy va o‘zbek tilida javob ber.`;
  try { await navigator.clipboard.writeText(prompt); document.getElementById("status").textContent = "Topshiriq nusxalandi."; }
  catch { document.getElementById("status").textContent = prompt; }
});
if ("serviceWorker" in navigator) window.addEventListener("load", () => navigator.serviceWorker.register("./sw.js").catch(()=>{}));