document.addEventListener("DOMContentLoaded", () => {
  const navItems = document.querySelectorAll(".nav-item");
  const pages = document.querySelectorAll(".page");

  function switchPage(pageId) {
    navItems.forEach(n => n.classList.toggle("active", n.dataset.page === pageId));
    pages.forEach(p => p.classList.toggle("active", p.id === pageId));
    if (pageId === "page-overview") loadStats();
    if (pageId === "page-review") { populateLectureDropdown("rev-subject-filter", "rev-lecture-filter"); renderNotes(); }
    if (pageId === "page-mistakes") renderBank();
    if (pageId === "page-export") populateLectureDropdown("exp-subject-filter", "exp-lecture-filter");
  }

  navItems.forEach(btn => btn.onclick = () => switchPage(btn.dataset.page));
  document.getElementById("quick-go-review").onclick = () => switchPage("page-review");
  document.getElementById("quick-go-exam").onclick = () => {
    switchPage("page-mistakes");
    document.getElementById("subtab-exam-btn").click();
  };

  function loadStats() {
    chrome.storage.local.get(["summaries", "examMistakes"], (res) => {
      const notes = res.summaries || [];
      const mistakes = res.examMistakes || [];
      const now = Date.now();
      const due = notes.filter(n => n.nextReview <= now).length;

      document.getElementById("stat-total-notes").textContent = notes.length;
      document.getElementById("stat-due-notes").textContent = due;
      document.getElementById("stat-total-mistakes").textContent = mistakes.length;
      document.getElementById("side-due-badge").textContent = due;
      document.getElementById("side-mis-badge").textContent = mistakes.length;
    });
  }

  function populateLectureDropdown(subSelectId, lecSelectId) {
    chrome.storage.local.get(["summaries"], (res) => {
      const all = res.summaries || [];
      const sub = document.getElementById(subSelectId).value;
      const filtered = sub === "ALL" ? all : all.filter(s => s.subject === sub);
      const lecs = [...new Set(filtered.map(s => s.lectureName || "محاضرة عامة"))];
      const lecSelect = document.getElementById(lecSelectId);
      lecSelect.innerHTML = `<option value="ALL">جميع المحاضرات (${lecs.length})</option>`;
      lecs.forEach(l => {
        const opt = document.createElement("option");
        opt.value = l;
        opt.textContent = l;
        lecSelect.appendChild(opt);
      });
    });
  }

  const revStatus = document.getElementById("rev-status-filter");
  const revSub = document.getElementById("rev-subject-filter");
  const revLec = document.getElementById("rev-lecture-filter");

  revSub.onchange = () => { populateLectureDropdown("rev-subject-filter", "rev-lecture-filter"); renderNotes(); };
  revStatus.onchange = renderNotes;
  revLec.onchange = renderNotes;

  function renderNotes() {
    chrome.storage.local.get(["summaries"], (res) => {
      const all = res.summaries || [];
      const now = Date.now();
      let list = all;

      if (revStatus.value === "unreviewed") list = list.filter(i => i.nextReview <= now);
      if (revStatus.value === "reviewed") list = list.filter(i => i.nextReview > now);
      if (revSub.value !== "ALL") list = list.filter(i => i.subject === revSub.value);
      if (revLec.value !== "ALL") list = list.filter(i => (i.lectureName || "محاضرة عامة") === revLec.value);

      const container = document.getElementById("notes-container");
      container.style.display = "block";
      container.innerHTML = list.length ? "" : "<p style='color:#94a3b8;'>لا توجد جمل تطابق الفلتر الحالي.</p>";

      const groups = {};
      list.forEach(item => {
        const key = `${item.subject}|||${item.lectureName || "محاضرة عامة"}`;
        if (!groups[key]) groups[key] = [];
        groups[key].push(item);
      });

      for (const [key, notes] of Object.entries(groups)) {
        const [subjectName, lectureTitle] = key.split("|||");

        const section = document.createElement("div");
        section.style.cssText = "background: #1e293b; border: 1px solid #334155; border-radius: 12px; margin-bottom: 12px; overflow: hidden;";

        // شريط عنوان المحاضرة (قابل للضغط للفتح والطي)
        const header = document.createElement("div");
        header.style.cssText = "display: flex; justify-content: space-between; align-items: center; padding: 14px 18px; cursor: pointer; user-select: none; transition: 0.2s;";
        header.onmouseover = () => header.style.background = "rgba(255, 255, 255, 0.04)";
        header.onmouseout = () => header.style.background = "transparent";

        header.innerHTML = `
          <div style="display: flex; align-items: center; gap: 10px;">
            <span class="arrow-icon" style="color: #2dd4bf; font-size: 13px; transition: transform 0.2s;">◀</span>
            <span style="background: rgba(20, 184, 166, 0.15); color: #2dd4bf; padding: 3px 9px; border-radius: 6px; font-size: 12px; font-weight: 800;">${subjectName}</span>
            <h3 style="margin: 0; font-size: 15px; color: #f8fafc;">📌 ${lectureTitle}</h3>
          </div>
          <div style="display: flex; align-items: center; gap: 10px;">
            <span style="background: #0f172a; border: 1px solid #334155; color: #cbd5e1; padding: 3px 10px; border-radius: 20px; font-size: 12px; font-weight: bold;">${notes.length} جملة</span>
            <span style="font-size: 12px; color: #14b8a6; font-weight: bold;">ابدأ المراجعة</span>
          </div>
        `;

        // محتوى الجمل (مخفي افتراضياً حتى تضغط على المحاضرة)
        const body = document.createElement("div");
        body.style.cssText = "display: none; padding: 16px 18px; border-top: 1px solid #334155; background: rgba(15, 23, 42, 0.4);";

        const grid = document.createElement("div");
        grid.className = "notes-grid";

        notes.forEach(item => {
          const isUnrev = item.nextReview <= now;
          const card = document.createElement("div");
          card.className = "note-card";
          card.style.borderTop = isUnrev ? "3px solid #f59e0b" : "3px solid #14b8a6";
          card.innerHTML = `
            <div>
              <div style="display:flex; justify-content:space-between; align-items:center;">
                <span style="font-size:11px; color:${isUnrev ? '#fbbf24' : '#2dd4bf'}; font-weight:bold;">
                  ${isUnrev ? "⏰ مستحقة للمراجعة" : "✅ تمت مراجعتها"}
                </span>
                <button data-id="${item.id}" data-act="del" style="background:none; border:none; color:#fb7185; cursor:pointer;">🗑️</button>
              </div>
              <div class="note-text">${item.text}</div>
            </div>
            <div style="display:flex; gap:6px; margin-top:10px;">
              ${isUnrev
                ? `<button class="btn btn-primary" style="flex:1; padding:7px;" data-id="${item.id}" data-act="rev">تمت المراجعة</button>
                   <button class="btn btn-danger" style="flex:1; padding:7px;" data-id="${item.id}" data-act="for">نسيتها</button>`
                : `<button class="btn btn-amber" style="flex:1; padding:7px;" data-id="${item.id}" data-act="unrev">إعادة للمراجعة</button>`}
              <button class="btn btn-dark" style="padding:7px 12px;" data-url="${item.url}" data-act="open">الدرس</button>
            </div>
          `;
          grid.appendChild(card);
        });

        body.appendChild(grid);

        // تبديل الفتح والطي عند الضغط على عنوان المحاضرة
        header.onclick = () => {
          const isOpen = body.style.display === "block";
          body.style.display = isOpen ? "none" : "block";
          header.querySelector(".arrow-icon").textContent = isOpen ? "◀" : "▼";
        };

        section.appendChild(header);
        section.appendChild(body);
        container.appendChild(section);
      }

      container.querySelectorAll("button").forEach(btn => {
        btn.onclick = (e) => {
          e.stopPropagation();
          const act = btn.dataset.act;
          if (act === "open") return chrome.tabs.create({ url: btn.dataset.url });
          const idx = all.findIndex(x => x.id === Number(btn.dataset.id));
          if (idx === -1) return;
          if (act === "del") all.splice(idx, 1);
          else if (act === "rev") all[idx].nextReview = Date.now() + 604800000;
          else if (act === "for") all[idx].nextReview = Date.now() + 86400000;
          else if (act === "unrev") all[idx].nextReview = Date.now() - 1000;
          chrome.storage.local.set({ summaries: all }, () => { renderNotes(); loadStats(); });
        };
      });
    });
  }
  const mViews = ["m-view-add", "m-view-list", "m-view-exam"];
  function showMView(id) {
    mViews.forEach(v => document.getElementById(v).style.display = (v === id ? (v === "m-view-add" ? "grid" : "block") : "none"));
  }
  document.getElementById("subtab-add-btn").onclick = () => showMView("m-view-add");
  document.getElementById("subtab-list-btn").onclick = () => { showMView("m-view-list"); renderBank(); };
  document.getElementById("subtab-exam-btn").onclick = () => {
    showMView("m-view-exam");
    document.getElementById("exam-setup").style.display = "block";
    document.getElementById("exam-arena").style.display = "none";
    document.getElementById("exam-result").style.display = "none";
  };

  let currentImg = "";
  const dropZone = document.getElementById("drop-zone");
  const fileInput = document.getElementById("file-input");

  function processImg(file) {
    if (!file || !file.type.startsWith("image/")) return;
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement("canvas");
        const scale = img.width > 850 ? 850 / img.width : 1;
        canvas.width = img.width * scale;
        canvas.height = img.height * scale;
        canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
        currentImg = canvas.toDataURL("image/jpeg", 0.8);
        document.getElementById("preview-img").src = currentImg;
        document.getElementById("preview-img").style.display = "block";
        document.getElementById("drop-placeholder").style.display = "none";
      };
      img.src = e.target.result;
    };
    reader.readAsDataURL(file);
  }

  dropZone.onclick = () => fileInput.click();
  fileInput.onchange = (e) => processImg(e.target.files[0]);
  document.addEventListener("paste", (e) => {
    for (let item of (e.clipboardData?.items || [])) {
      if (item.type.startsWith("image/")) { processImg(item.getAsFile()); break; }
    }
  });

  document.getElementById("save-mistake-btn").onclick = () => {
    const rightAns = document.getElementById("m-right").value.trim();
    if (!currentImg) return alert("ارفع صورة السؤال أو الصقها بـ Ctrl + V أولاً.");
    if (!rightAns) return alert("اكتب الإجابة الصحيحة.");
    chrome.storage.local.get(["examMistakes"], (res) => {
      const list = res.examMistakes || [];
      list.unshift({
        id: Date.now(),
        subject: document.getElementById("m-subject").value,
        image: currentImg,
        wrongAns: document.getElementById("m-wrong").value.trim() || "غير محدد",
        rightAns,
        explanation: document.getElementById("m-exp").value.trim() || "لا يوجد تفسير.",
        masteredCount: 0
      });
      chrome.storage.local.set({ examMistakes: list }, () => {
        alert("✅ تم حفظ السؤال!");
        currentImg = "";
        document.getElementById("preview-img").style.display = "none";
        document.getElementById("drop-placeholder").style.display = "block";
        document.getElementById("m-wrong").value = "";
        document.getElementById("m-right").value = "";
        document.getElementById("m-exp").value = "";
        loadStats();
      });
    });
  };

  function renderBank() {
    chrome.storage.local.get(["examMistakes"], (res) => {
      const all = res.examMistakes || [];
      const sub = document.getElementById("bank-subject-filter").value;
      const filtered = sub === "ALL" ? all : all.filter(m => m.subject === sub);
      const bankList = document.getElementById("bank-list");
      bankList.innerHTML = filtered.length ? "" : "<p style='color:#94a3b8;'>لا توجد أخطاء مسجلة هنا.</p>";

      filtered.forEach(item => {
        const card = document.createElement("div");
        card.className = "mistake-card";
        card.innerHTML = `
          <img src="${item.image}">
          <div>
            <div style="display:flex; justify-content:space-between; margin-bottom:8px;">
              <span style="color:#2dd4bf; font-weight:bold;">${item.subject} (أتقنته ${item.masteredCount} مرة)</span>
              <button data-id="${item.id}" class="del-m" style="background:none; border:none; color:#fb7185; cursor:pointer;">🗑️ حذف</button>
            </div>
            <div class="ans-box ans-wrong"><b>❌ إجابتك:</b> ${item.wrongAns}</div>
            <div class="ans-box ans-right"><b>✅ الصح:</b> ${item.rightAns}</div>
            <div class="ans-box ans-exp"><b>💡 التفسير:</b> ${item.explanation}</div>
          </div>
        `;
        bankList.appendChild(card);
      });

      bankList.querySelectorAll(".del-m").forEach(btn => {
        btn.onclick = () => {
          const updated = all.filter(x => x.id !== Number(btn.dataset.id));
          chrome.storage.local.set({ examMistakes: updated }, () => { renderBank(); loadStats(); });
        };
      });
    });
  }
  document.getElementById("bank-subject-filter").onchange = renderBank;

  let examQueue = [], qIdx = 0, score = 0;
  document.getElementById("start-exam-btn").onclick = () => {
    const sub = document.getElementById("exam-subject-select").value;
    chrome.storage.local.get(["examMistakes"], (res) => {
      let all = res.examMistakes || [];
      if (sub !== "ALL") all = all.filter(m => m.subject === sub);
      if (!all.length) return alert("لا توجد أسئلة مسجلة لهذه المادة.");
      examQueue = all.sort(() => Math.random() - 0.5);
      qIdx = 0; score = 0;
      document.getElementById("exam-setup").style.display = "none";
      document.getElementById("exam-arena").style.display = "block";
      showQ();
    });
  };

  function showQ() {
    const q = examQueue[qIdx];
    document.getElementById("exam-progress").textContent = `سؤال ${qIdx + 1} من ${examQueue.length}`;
    document.getElementById("exam-sub-badge").textContent = q.subject;
    document.getElementById("exam-q-img").src = q.image;
    document.getElementById("reveal-box").style.display = "none";
    document.getElementById("reveal-ans-btn").style.display = "inline-block";
  }

  document.getElementById("reveal-ans-btn").onclick = () => {
    const q = examQueue[qIdx];
    document.getElementById("exam-wrong-text").innerHTML = `<b>❌ إجابتك:</b> ${q.wrongAns}`;
    document.getElementById("exam-right-text").innerHTML = `<b>✅ الصح:</b> ${q.rightAns}`;
    document.getElementById("exam-exp-text").innerHTML = `<b>💡 التفسير:</b> ${q.explanation}`;
    document.getElementById("reveal-ans-btn").style.display = "none";
    document.getElementById("reveal-box").style.display = "block";
  };

  function nextQ(ok) {
    if (ok) {
      score++;
      chrome.storage.local.get(["examMistakes"], (res) => {
        const all = res.examMistakes || [];
        const idx = all.findIndex(x => x.id === examQueue[qIdx].id);
        if (idx !== -1) { all[idx].masteredCount = (all[idx].masteredCount || 0) + 1; chrome.storage.local.set({ examMistakes: all }); }
      });
    }
    qIdx++;
    if (qIdx < examQueue.length) showQ();
    else {
      document.getElementById("exam-arena").style.display = "none";
      document.getElementById("exam-result").style.display = "block";
      document.getElementById("exam-score-text").textContent = `نتيجتك: ${score} من ${examQueue.length}`;
    }
  }
  document.getElementById("btn-got-it").onclick = () => nextQ(true);
  document.getElementById("btn-still-hard").onclick = () => nextQ(false);
  document.getElementById("restart-exam-btn").onclick = () => document.getElementById("subtab-exam-btn").click();

  document.getElementById("exp-subject-filter").onchange = () => populateLectureDropdown("exp-subject-filter", "exp-lecture-filter");

  function getFilteredNotes(cb) {
    chrome.storage.local.get(["summaries"], (res) => {
      let items = res.summaries || [];
      const sub = document.getElementById("exp-subject-filter").value;
      const lec = document.getElementById("exp-lecture-filter").value;
      if (sub !== "ALL") items = items.filter(s => s.subject === sub);
      if (lec !== "ALL") items = items.filter(s => (s.lectureName || "محاضرة عامة") === lec);
      items.sort((a, b) => a.createdAt - b.createdAt);
      cb(items);
    });
  }

  document.getElementById("exp-md-btn").onclick = () => {
    getFilteredNotes(items => {
      if (!items.length) return alert("لا توجد جمل للتصدير.");
      let md = "# ملخصات المحاضرات\n\n";
      items.forEach((n, i) => { md += `${i + 1}. [${n.subject} - ${n.lectureName || ""}] ${n.text}\n`; });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(new Blob([md], { type: "text/markdown;charset=utf-8" }));
      a.download = "ملخصات_المحاضرات.md";
      a.click();
    });
  };

  document.getElementById("exp-pdf-btn").onclick = () => {
    getFilteredNotes(items => {
      if (!items.length) return alert("لا توجد جمل للتصدير.");
      chrome.storage.local.set({ pendingExportItems: items }, () => chrome.tabs.create({ url: chrome.runtime.getURL("export.html") }));
    });
  };

  document.getElementById("backup-export-btn").onclick = () => {
    chrome.storage.local.get(["summaries", "examMistakes"], (res) => {
      const a = document.createElement("a");
      a.href = URL.createObjectURL(new Blob([JSON.stringify(res)], { type: "application/json" }));
      a.download = `نسخة_احتياطية_${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
    });
  };
  document.getElementById("backup-import-btn").onclick = () => document.getElementById("backup-file-input").click();
  document.getElementById("backup-file-input").onchange = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      try {
        const data = JSON.parse(ev.target.result);
        if (!Array.isArray(data.summaries) && !Array.isArray(data.examMistakes)) {
          return alert("❌ تنسيق الملف غير صحيح.");
        }
        chrome.storage.local.set({
          summaries: Array.isArray(data.summaries) ? data.summaries : [],
          examMistakes: Array.isArray(data.examMistakes) ? data.examMistakes : []
        }, () => {
          alert("✅ تمت استعادة النسخة الاحتياطية بنجاح!");
          loadStats();
        });
      } catch {
        alert("❌ ملف تالف أو غير صالح.");
      }
    };
    reader.readAsText(file);
  };

  loadStats();
});
