const $ = (id) => document.getElementById(id);
function setStatus(msg, ok) { const s = $("status"); s.textContent = msg; s.className = ok ? "ok" : "err"; }

async function getRows() { return (await chrome.storage.local.get({ rows: [] })).rows; }

async function render() {
  const rows = await getRows();
  $("count").textContent = rows.length + " ردیف";
  $("rows").innerHTML = "";
  rows.slice().reverse().forEach((r0) => {
    const r = ensure(r0);
    const tr = document.createElement("tr");
    const cells = [r.brand || "–", r.shortName || "–", r.rating || "–", r.reviews || "–", r.price ? r.price + " " + r.currency : "–", r.availability || "–", r.competitors || "–"];
    cells.forEach((c, i) => {
      const td = document.createElement("td"); td.textContent = c; td.title = c;
      if (i === 0 || i === 1) td.className = "name";
      if (i === 5) td.className = c === "Out of stock" ? "out" : c === "In stock" ? "in" : "";
      tr.appendChild(td);
    });
    $("rows").appendChild(tr);
  });
}

$("add").addEventListener("click", async () => {
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    const [{ result }] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: extractFromPage });
    if (!result || result.error) return setStatus(result ? result.error : "خواندن صفحه ممکن نشد.", false);
    const r = await saveRow(normalize(result));
    let msg = r.updated ? "ردیف قبلی این محصول به‌روزرسانی شد ✓" : "به لیست اضافه شد ✓";
    if (r.sheetsOn && !r.sheetsError) msg += " و به Sheets رفت ✓";
    if (r.sheetsError) return setStatus(msg + " (ارسال به Sheets ناموفق: " + r.sheetsError + ")", false), render();
    setStatus(msg, true); await render();
  } catch (e) { setStatus("خطا: " + e.message, false); }
});

$("download").addEventListener("click", async () => {
  const rows = await getRows();
  if (!rows.length) return setStatus("لیست خالی است.", false);
  const esc = (v) => '"' + String(v == null ? "" : v).replace(/"/g, '""') + '"';
  const csv = "\uFEFF" + [HEADERS, ...rows.map(rowToArray)].map((r) => r.map(esc).join(",")).join("\r\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  a.download = "amazon_products_" + new Date().toISOString().slice(0, 10) + ".csv";
  a.click();
});

$("clear").addEventListener("click", async () => {
  if (confirm("همهٔ ردیف‌های ذخیره‌شده پاک شود؟")) { await chrome.storage.local.set({ rows: [] }); await render(); setStatus("لیست پاک شد.", true); }
});

$("saveSettings").addEventListener("click", async () => {
  await chrome.storage.local.set({ sheetsOn: $("sheetsOn").checked, sheetsUrl: $("sheetsUrl").value.trim() });
  setStatus("تنظیمات ذخیره شد ✓", true);
});

(async () => {
  const s = await chrome.storage.local.get({ sheetsOn: false, sheetsUrl: "" });
  $("sheetsOn").checked = s.sheetsOn; $("sheetsUrl").value = s.sheetsUrl;
  await render();
})();
