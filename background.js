chrome.runtime.onInstalled.addListener(() => {
  chrome.storage.local.get(["settings", "summaries", "savedLectures"], (res) => {
    if (!res.settings) {
      chrome.storage.local.set({
        settings: { intervalMinutes: 20, subject: "الفيزياء", lectureName: "" },
        sessionState: "STOPPED"
      });
    }
    if (!res.summaries) chrome.storage.local.set({ summaries: [] });
    if (!res.savedLectures) chrome.storage.local.set({ savedLectures: [] });
  });
  chrome.alarms.create("reviewCheckAlarm", { periodInMinutes: 60 });
});

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg.action === "START_SESSION") {
    const rawMin = parseInt(msg.intervalMinutes) || 20;
    const minutes = Math.max(1, Math.min(180, rawMin));
    const lectureName = (msg.lectureName || "").trim() || "محاضرة بدون عنوان";
    const targetEndTime = Date.now() + minutes * 60000;

    chrome.storage.local.set({
      sessionState: "RUNNING",
      targetEndTime: targetEndTime,
      remainingMs: null,
      settings: { intervalMinutes: minutes, subject: msg.subject, lectureName: lectureName }
    }, () => {
      chrome.alarms.clear("lectureFocusAlarm", () => {
        chrome.alarms.create("lectureFocusAlarm", { delayInMinutes: minutes });
        sendResponse({ status: "started" });
      });
    });
    return true;
  }

  if (msg.action === "PAUSE_SESSION") {
    chrome.storage.local.get(["targetEndTime"], (res) => {
      const rem = Math.max(1000, (res.targetEndTime || Date.now()) - Date.now());
      chrome.alarms.clear("lectureFocusAlarm", () => {
        chrome.storage.local.set({
          sessionState: "PAUSED",
          remainingMs: rem,
          targetEndTime: null
        }, () => sendResponse({ status: "paused" }));
      });
    });
    return true;
  }

  if (msg.action === "RESUME_SESSION") {
    chrome.storage.local.get(["remainingMs"], (res) => {
      const rem = res.remainingMs || 60000;
      const targetEndTime = Date.now() + rem;
      chrome.storage.local.set({
        sessionState: "RUNNING",
        targetEndTime: targetEndTime,
        remainingMs: null
      }, () => {
        chrome.alarms.create("lectureFocusAlarm", { delayInMinutes: rem / 60000 });
        sendResponse({ status: "resumed" });
      });
    });
    return true;
  }

  // تعليق المحاضرة وحفظها للاستكمال لاحقاً
  if (msg.action === "SUSPEND_SESSION") {
    chrome.storage.local.get(["settings", "savedLectures"], (res) => {
      const saved = res.savedLectures || [];
      const cur = res.settings;
      if (cur && cur.lectureName) {
        const filtered = saved.filter(l => !(l.subject === cur.subject && l.lectureName === cur.lectureName));
        filtered.unshift({
          subject: cur.subject,
          lectureName: cur.lectureName,
          intervalMinutes: cur.intervalMinutes || 20,
          savedAt: Date.now()
        });
        chrome.alarms.clear("lectureFocusAlarm", () => {
          chrome.storage.local.set({
            savedLectures: filtered,
            sessionState: "STOPPED",
            targetEndTime: null,
            remainingMs: null
          }, () => sendResponse({ status: "suspended" }));
        });
      }
    });
    return true;
  }

  // إنهاء المحاضرة نهائياً وحذفها من قائمة المعلقات
  if (msg.action === "STOP_SESSION") {
    chrome.storage.local.get(["settings", "savedLectures"], (res) => {
      const saved = res.savedLectures || [];
      const cur = res.settings || {};
      const updatedSaved = saved.filter(l => !(l.subject === cur.subject && l.lectureName === cur.lectureName));

      chrome.alarms.clear("lectureFocusAlarm", () => {
        chrome.storage.local.set({
          savedLectures: updatedSaved,
          sessionState: "STOPPED",
          targetEndTime: null,
          remainingMs: null
        }, () => sendResponse({ status: "stopped" }));
      });
    });
    return true;
  }

  if (msg.action === "SAVE_SUMMARIES" || msg.action === "SAVE_SUMMARY") {
    chrome.storage.local.get(["summaries", "settings"], (res) => {
      const summaries = res.summaries || [];
      const now = Date.now();
      const textsList = msg.texts || (msg.text ? [msg.text] : []);

      textsList.forEach((txt, index) => {
        summaries.unshift({
          id: now + index,
          text: txt,
          subject: res.settings?.subject || "عام",
          lectureName: res.settings?.lectureName || "محاضرة عامة",
          url: msg.url,
          title: msg.title,
          timestamp: msg.timestamp || 0,
          createdAt: now + index,
          nextReview: now + 86400000
        });
      });

      chrome.storage.local.set({ summaries }, () => {
        sendResponse({ status: "saved" });
      });
    });
    return true;
  }
});

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === "lectureFocusAlarm") {
    chrome.storage.local.get(["sessionState", "settings"], (res) => {
      if (res.sessionState !== "RUNNING") return;
      chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
        if (tabs[0]?.id) {
          chrome.tabs.sendMessage(tabs[0].id, { action: "TRIGGER_PROMPT" }).catch(() => {});
        }
      });
      const minutes = res.settings?.intervalMinutes || 20;
      const nextTarget = Date.now() + minutes * 60000;
      chrome.storage.local.set({ targetEndTime: nextTarget }, () => {
        chrome.alarms.create("lectureFocusAlarm", { delayInMinutes: minutes });
      });
    });
  }

  if (alarm.name === "reviewCheckAlarm") {
    chrome.storage.local.get(["summaries"], (res) => {
      const now = Date.now();
      const due = (res.summaries || []).filter(s => s.nextReview <= now);
      if (due.length > 0) {
        chrome.notifications.create({
          type: "basic",
          iconUrl: "icon.png",
          title: "وقت المراجعة السريعة!",
          message: "لديك " + due.length + " ملخصات تحتاج مراجعة الآن."
        });
      }
    });
  }
});
