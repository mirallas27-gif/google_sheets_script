importScripts("shared.js");

function flash(text, color) {
  chrome.action.setBadgeBackgroundColor({ color });
  chrome.action.setBadgeText({ text });
  setTimeout(() => chrome.action.setBadgeText({ text: "" }), 1800);
}

chrome.commands.onCommand.addListener(async (cmd) => {
  if (cmd !== "add-page") return;
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    const [{ result }] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: extractFromPage });
    if (!result || result.error) return flash("!", "#b3261e");
    const r = await saveRow(normalize(result));
    flash(r.sheetsError ? "S!" : r.updated ? "↻" : "✓", r.sheetsError ? "#e07a1f" : "#1b998b");
  } catch (e) { flash("!", "#b3261e"); }
});
