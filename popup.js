document.addEventListener("DOMContentLoaded", () => {
  const subjectSelect = document.getElementById("subject-select");
  const lectureInput = document.getElementById("lecture-input");
  const intervalInput = document.getElementById("interval-input");
  const statusText = document.getElementById("status-text");
  const countdownDisplay = document.getElementById("countdown-display");
  const startBtn = document.getElementById("start-btn");
  const activeControls = document.getElementById("active-controls");
  const pauseResumeBtn = document.getElementById("pause-resume-btn");
  const suspendBtn = document.getElementById("suspend-btn");
  const stopBtn = document.getElementById("stop-btn");
  const testNowBtn = document.getElementById("test-now-btn");
  const openDashBtn = document.getElementById("open-dashboard-btn");
  const savedBox = document.getElementById("saved-lectures-box");
  const savedSelect = document.getElementById("saved-lectures-select");

  let timerInterval = null;

  openDashBtn.onclick = () => {
    chrome.tabs.create({ url: chrome.runtime.getURL("dashboard.html") });
  };

  function formatTime(ms) {
    const totalSeconds = Math.max(0, Math.ceil(ms / 1000));
    const mins = Math.floor(totalSeconds / 60);
    const secs = totalSeconds % 60;
    return String(mins).padStart(2, "0") + ":" + String(secs).padStart(2, "0");
  }

  function updateUI() {
    if (timerInterval) clearInterval(timerInterval);

    chrome.storage.local.get(
      ["sessionState", "targetEndTime", "remainingMs", "settings", "summaries", "examMistakes", "savedLectures"],
      (res) => {
        const state = res.sessionState || "STOPPED";
        const savedList = res.savedLectures || [];

        if (res.settings) {
          subjectSelect.value = res.settings.subject || "الفيزياء";
          lectureInput.value = res.settings.lectureName || "";
          intervalInput.value = res.settings.intervalMinutes || 20;
        }

        if (state === "RUNNING") {
          statusText.innerHTML = "🟢 نشط: <b>" + lectureInput.value + "</b> (" + subjectSelect.value + ")";
          statusText.style.color = "#2dd4bf";
          countdownDisplay.style.display = "block";
          countdownDisplay.classList.remove("timer-paused");
          savedBox.style.display = "none";
          startBtn.style.display = "none";
          activeControls.style.display = "flex";
          pauseResumeBtn.textContent = "⏸️ راحة";
          pauseResumeBtn.className = "btn btn-pause";
          subjectSelect.disabled = true;
          lectureInput.disabled = true;
          intervalInput.disabled = true;

          const tick = () => {
            const left = (res.targetEndTime || Date.now()) - Date.now();
            countdownDisplay.textContent = formatTime(left);
            if (left <= 0) setTimeout(updateUI, 1000);
          };
          tick();
          timerInterval = setInterval(tick, 500);

        } else if (state === "PAUSED") {
          statusText.innerHTML = "⏸️ راحة مؤقتة: <b>" + lectureInput.value + "</b>";
          statusText.style.color = "#fbbf24";
          countdownDisplay.style.display = "block";
          countdownDisplay.classList.add("timer-paused");
          countdownDisplay.textContent = formatTime(res.remainingMs || 0);
          savedBox.style.display = "none";
          startBtn.style.display = "none";
          activeControls.style.display = "flex";
          pauseResumeBtn.textContent = "▶️ كمل";
          pauseResumeBtn.className = "btn btn-resume";
          subjectSelect.disabled = true;
          lectureInput.disabled = true;
          intervalInput.disabled = true;

        } else {
          statusText.textContent = "⚪ الجلسة متوقفة — اختر محاضرة أو ابدأ جديدة";
          statusText.style.color = "#94a3b8";
          countdownDisplay.style.display = "none";
          startBtn.style.display = "block";
          activeControls.style.display = "none";
          subjectSelect.disabled = false;
          lectureInput.disabled = false;
          intervalInput.disabled = false;

          // عرض قائمة المحاضرات المعلقة إن وجدت
          if (savedList.length > 0) {
            savedBox.style.display = "block";
            savedSelect.innerHTML = `<option value="">-- اختر محاضرة غير مكتملة (${savedList.length}) --</option>`;
            savedList.forEach((item, idx) => {
              const opt = document.createElement("option");
              opt.value = idx;
              opt.textContent = `[${item.subject}] ${item.lectureName}`;
              savedSelect.appendChild(opt);
            });

            savedSelect.onchange = () => {
              if (savedSelect.value === "") return;
              const chosen = savedList[Number(savedSelect.value)];
              if (chosen) {
                subjectSelect.value = chosen.subject;
                lectureInput.value = chosen.lectureName;
                intervalInput.value = chosen.intervalMinutes || 20;
              }
            };
          } else {
            savedBox.style.display = "none";
          }
        }

        const now = Date.now();
        const all = res.summaries || [];
        document.getElementById("due-count").textContent = all.filter(s => s.nextReview <= now).length;
        document.getElementById("mistakes-count").textContent = (res.examMistakes || []).length;
      }
    );
  }

  startBtn.onclick = () => {
    const lecName = lectureInput.value.trim();
    if (!lecName) {
      lectureInput.style.borderColor = "#f43f5e";
      lectureInput.focus();
      return;
    }
    lectureInput.style.borderColor = "#334155";
    chrome.runtime.sendMessage({
      action: "START_SESSION",
      intervalMinutes: intervalInput.value,
      subject: subjectSelect.value,
      lectureName: lecName
    }, updateUI);
  };

  pauseResumeBtn.onclick = () => {
    chrome.storage.local.get(["sessionState"], (res) => {
      const action = res.sessionState === "RUNNING" ? "PAUSE_SESSION" : "RESUME_SESSION";
      chrome.runtime.sendMessage({ action }, updateUI);
    });
  };

  suspendBtn.onclick = () => {
    chrome.runtime.sendMessage({ action: "SUSPEND_SESSION" }, () => {
      lectureInput.value = "";
      updateUI();
    });
  };

  stopBtn.onclick = () => {
    chrome.runtime.sendMessage({ action: "STOP_SESSION" }, () => {
      lectureInput.value = "";
      updateUI();
    });
  };

  testNowBtn.onclick = () => {
    const lecName = lectureInput.value.trim() || "محاضرة تجريبية";
    chrome.storage.local.set({
      settings: {
        intervalMinutes: parseInt(intervalInput.value) || 20,
        subject: subjectSelect.value,
        lectureName: lecName
      }
    }, () => {
      chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
        if (tabs[0]?.id) {
          chrome.tabs.sendMessage(tabs[0].id, { action: "TRIGGER_PROMPT" });
          window.close();
        }
      });
    });
  };

  updateUI();
});
