document.addEventListener("DOMContentLoaded", () => {
  document.getElementById("export-date").textContent = "تاريخ التصدير: " + new Date().toLocaleDateString("ar-EG");

  chrome.storage.local.get(["pendingExportItems"], (res) => {
    const items = res.pendingExportItems || [];
    const contentDiv = document.getElementById("content");

    const grouped = {};
    items.forEach(item => {
      const sub = item.subject || "عام";
      const lec = item.lectureName || "محاضرة عامة";
      if (!grouped[sub]) grouped[sub] = {};
      if (!grouped[sub][lec]) grouped[sub][lec] = [];
      grouped[sub][lec].push(item);
    });

    for (const [sub, lectures] of Object.entries(grouped)) {
      const subDiv = document.createElement("div");
      subDiv.className = "subject-block";
      
      const subTitle = document.createElement("div");
      subTitle.className = "subject-title";
      subTitle.textContent = "المادة: " + sub;
      subDiv.appendChild(subTitle);

      for (const [lec, notes] of Object.entries(lectures)) {
        const lecDiv = document.createElement("div");
        lecDiv.className = "lecture-block";
        
        const lecTitle = document.createElement("div");
        lecTitle.className = "lecture-title";
        lecTitle.textContent = "📌 " + lec;
        lecDiv.appendChild(lecTitle);

        const ol = document.createElement("ol");
        notes.forEach(n => {
          const li = document.createElement("li");
          li.textContent = n.text;
          ol.appendChild(li);
        });

        lecDiv.appendChild(ol);
        subDiv.appendChild(lecDiv);
      }
      contentDiv.appendChild(subDiv);
    }

    setTimeout(() => window.print(), 400);
  });

  document.getElementById("manual-print-btn").onclick = () => window.print();
});
