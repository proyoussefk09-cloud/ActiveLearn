let capturedTime = 0;

function pauseAllVideos() {
  if (document.fullscreenElement) {
    document.exitFullscreen().catch(() => {});
  }
  const videos = document.querySelectorAll("video");
  videos.forEach((v) => {
    if (!v.paused) {
      capturedTime = Math.floor(v.currentTime);
      v.pause();
    }
  });
}

function resumeAllVideos() {
  const videos = document.querySelectorAll("video");
  videos.forEach((v) => {
    v.play().catch(() => {});
  });
}

function showSummaryOverlay() {
  if (window.top !== window.self) return;
  if (document.getElementById("focus-lock-overlay")) return;

  let pendingNotes = [];

  const overlay = document.createElement("div");
  overlay.id = "focus-lock-overlay";
  overlay.style.cssText = `
    position: fixed; top: 0; left: 0; width: 100vw; height: 100vh;
    background: rgba(15, 23, 42, 0.96); z-index: 2147483647;
    display: flex; align-items: center; justify-content: center;
    font-family: system-ui, -apple-system, sans-serif; direction: rtl;
  `;

  overlay.innerHTML = `
    <div style="background: #1e293b; border: 1px solid #334155; padding: 26px; border-radius: 14px; width: 92%; max-width: 500px; text-align: right; box-shadow: 0 20px 25px -5px rgba(0,0,0,0.6);">
      <h2 style="margin: 0 0 6px 0; color: #f8fafc; font-size: 20px;">⏸️ نقطة تفتيش الفهم</h2>
      <p style="margin: 0 0 14px 0; color: #cbd5e1; font-size: 13px; line-height: 1.5;">
        لخّص أهم الأفكار أو القوانين التي فهمتها في الجزء الماضي (يمكنك إضافة جملة واحدة أو أكثر):
      </p>

      <div id="pending-notes-list" style="max-height: 120px; overflow-y: auto; margin-bottom: 10px;"></div>

      <textarea id="focus-summary-input" rows="3" placeholder="اكتب جملة التلخيص أو الملاحظة هنا..."
        style="width: 100%; box-sizing: border-box; padding: 12px; background: #0f172a; color: #f8fafc; border: 2px solid #334155; border-radius: 8px; font-size: 14px; font-family: inherit; resize: none; outline: none;"></textarea>
      
      <div id="focus-error-msg" style="color: #fb7185; font-size: 12px; margin-top: 6px; display: none;">
        اكتب جملة مفيدة (5 أحرف على الأقل) لإغلاق القفل.
      </div>

      <div style="display: flex; gap: 8px; margin-top: 14px;">
        <button id="focus-add-more-btn"
          style="flex: 1; background: #334155; color: #f8fafc; border: 1px solid #475569; padding: 11px; border-radius: 8px; font-size: 13px; font-weight: bold; cursor: pointer;">
          ➕ إضافة جملة أخرى
        </button>
        <button id="focus-save-btn"
          style="flex: 1.4; background: #14b8a6; color: #042f2e; border: none; padding: 11px; border-radius: 8px; font-size: 14px; font-weight: bold; cursor: pointer;">
          ✅ حفظ واستكمال المحاضرة
        </button>
      </div>
    </div>
  `;

  document.body.appendChild(overlay);
  const input = document.getElementById("focus-summary-input");
  const listDiv = document.getElementById("pending-notes-list");
  const addMoreBtn = document.getElementById("focus-add-more-btn");
  const saveBtn = document.getElementById("focus-save-btn");
  const err = document.getElementById("focus-error-msg");
  input.focus();

  function renderPending() {
    listDiv.innerHTML = "";
    pendingNotes.forEach((note, idx) => {
      const row = document.createElement("div");
      row.style.cssText = "background: #0f172a; border: 1px solid #334155; padding: 7px 10px; border-radius: 6px; margin-bottom: 6px; display: flex; justify-content: space-between; align-items: center; font-size: 13px; color: #5eead4;";
      
      const span = document.createElement("span");
      span.textContent = `${idx + 1}. ${note}`;
      
      const del = document.createElement("button");
      del.textContent = "✖";
      del.style.cssText = "background: none; border: none; color: #fb7185; cursor: pointer; font-size: 12px;";
      del.onclick = () => {
        pendingNotes.splice(idx, 1);
        renderPending();
      };

      row.appendChild(span);
      row.appendChild(del);
      listDiv.appendChild(row);
    });
  }

  addMoreBtn.onclick = () => {
    const text = input.value.trim();
    if (text.length < 5) {
      err.style.display = "block";
      return;
    }
    err.style.display = "none";
    pendingNotes.push(text);
    input.value = "";
    renderPending();
    input.focus();
  };

  saveBtn.onclick = () => {
    const currentText = input.value.trim();
    if (currentText.length >= 5) {
      pendingNotes.push(currentText);
    }

    if (pendingNotes.length === 0) {
      err.style.display = "block";
      return;
    }

    chrome.runtime.sendMessage({
      action: "SAVE_SUMMARIES",
      texts: pendingNotes,
      url: window.location.href,
      title: document.title,
      timestamp: capturedTime
    }, () => {
      overlay.remove();
      chrome.runtime.sendMessage({ action: "RESUME_VIDEOS_BROADCAST" });
      resumeAllVideos();
    });
  };
}

chrome.runtime.onMessage.addListener((msg) => {
  if (msg.action === "TRIGGER_PROMPT") {
    pauseAllVideos();
    setTimeout(showSummaryOverlay, 150);
  }
  if (msg.action === "RESUME_VIDEOS_BROADCAST") {
    resumeAllVideos();
  }
});
