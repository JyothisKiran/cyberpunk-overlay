const toggles = new Map();

chrome.action.onClicked.addListener(({ id: tabId }) => {
  if (typeof tabId !== "number") return;

  const previous = toggles.get(tabId) ?? Promise.resolve();
  const current = previous.then(() => toggleTab(tabId));
  toggles.set(tabId, current);
  current.finally(() => {
    if (toggles.get(tabId) === current) toggles.delete(tabId);
  });
});

async function toggleTab(tabId) {
  try {
    const [page] = await chrome.scripting.executeScript({
      target: { tabId },
      func: () => Boolean(globalThis.cyberpunkOverlay),
    });
    const target = { tabId, documentIds: [page.documentId] };
    const stylesheet = { target, files: ["overlay.css"], origin: "USER" };
    const enabled = !page.result;

    if (enabled) {
      // Chrome injects user styles independently of the page's style-src policy.
      await chrome.scripting.insertCSS(stylesheet);
      try {
        await chrome.scripting.executeScript({ target, files: ["overlay.js"] });
      } catch (error) {
        await chrome.scripting.removeCSS(stylesheet);
        throw error;
      }
    } else {
      await chrome.scripting.executeScript({
        target,
        func: () => globalThis.cyberpunkOverlay?.disable(),
      });
      await chrome.scripting.removeCSS(stylesheet);
    }

    // A navigation during the toggle can replace the document before the badge update.
    const [current] = await chrome.scripting.executeScript({
      target: { tabId },
      func: () => Boolean(globalThis.cyberpunkOverlay),
    }).catch(() => []);
    if (current?.documentId === page.documentId) {
      await setAction(tabId, enabled ? "ON" : "", enabled ? "#00F3FF" : "#141622",
        enabled ? "Cyberpunk Mode is on" : "Toggle Cyberpunk Mode");
    }
  } catch (error) {
    console.warn("Cyberpunk Overlay could not be toggled on this page:", error);
    await setAction(tabId, "!", "#FF2DAA", "Cyberpunk Mode is unavailable on this page").catch(() => {});
  }
}

function setAction(tabId, text, color, title) {
  return Promise.all([
    chrome.action.setBadgeBackgroundColor({ tabId, color }),
    chrome.action.setBadgeText({ tabId, text }),
    chrome.action.setTitle({ tabId, title }),
  ]);
}

chrome.tabs.onUpdated.addListener((tabId, changeInfo) => {
  if (changeInfo.status === "loading") {
    setAction(tabId, "", "#141622", "Toggle Cyberpunk Mode").catch(() => {});
  }
});
