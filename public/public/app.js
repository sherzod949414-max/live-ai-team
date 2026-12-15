const buttons = [...document.querySelectorAll(".role")];
let selectedRole = "director";

buttons.forEach(button => {
  button.addEventListener("click", () => {
    selectedRole = button.dataset.role;
    buttons.forEach(b => b.classList.toggle("active", b === button));
  });
});

document.getElementById("send").addEventListener("click", async () => {
  const task = document.getElementById("task").value.trim();
  const status = document.getElementById("status");
  const answer = document.getElementById("answer");
  const send = document.getElementById("send");

  if (!task) {
    status.textContent = "Avval topshiriqni yozing.";
    return;
  }

  send.disabled = true;
  status.textContent = "AI javob tayyorlamoqda...";
  answer.textContent = "";

  try {
    const response = await fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ role: selectedRole, task })
    });

    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Xatolik yuz berdi.");

    answer.textContent = data.answer;
    status.textContent = "Javob tayyor!";
  } catch (error) {
    status.textContent = error.message;
  } finally {
    send.disabled = false;
  }
});
