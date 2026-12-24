importScripts("settings.js");

const queue = new Map();
const stylesheet = { files: ["overlay.css"], origin: "USER" };

function serialize(tabId, operation) {
  const task = (queue.get(tabId) ?? Promise.resolve()).then(operation);
  queue.set(tabId, task);
  const cleanup = () => { if (queue.get(tabId) === task) queue.delete(tabId); };
  task.then(cleanup, cleanup);
  return task;
}

async function inspect(tabId) {
  const [result] = await chrome.scripting.executeScript({
    target: { tabId },
    func: () => Boolean(globalThis.cyberpunkOverlay),
  });
  return result;
}

async function badge(tabId, status) {
  await Promise.all([
    chrome.action.setBadgeText({ tabId, text: status === "on" ? "ON" : status === "unavailable" ? "!" : "" }),
    chrome.action.setBadgeBackgroundColor({ tabId, color: status === "on" ? "#00F3FF" : "#A61A71" }),
    chrome.action.setTitle({ tabId, title: status === "on" ? "Cyberpunk Overlay is on" :
      status === "unavailable" ? "Cyberpunk Overlay is unavailable on this page" : "Cyberpunk Overlay" }),
  ]);
  // Keep an open popup in sync when the keyboard command bypasses its switch.
  chrome.runtime.sendMessage({ type: "tab-status", tabId, status }).catch(() => {});
}

async function act(tabId, request) {
  let page;
  try {
    page = await inspect(tabId);
    const target = { tabId, documentIds: [page.documentId] };
    let enabled = page.result;
    if (request.type === "preview") {
      if (!enabled) {
        await badge(tabId, "off");
        return { status: "off", played: false };
      }
      const [preview] = await chrome.scripting.executeScript({
        target, func: kind => globalThis.cyberpunkOverlay?.preview(kind), args: [request.kind],
      });
      await badge(tabId, "on");
      return { status: "on", played: preview.result === true };
    }
    if (request.type === "toggle") {
      if (enabled) {
        await chrome.scripting.executeScript({ target, func: () => globalThis.cyberpunkOverlay?.disable() });
        await chrome.scripting.removeCSS({ ...stylesheet, target });
      } else {
        const { key, normalize } = cyberpunkSettings;
        const value = normalize((await chrome.storage.local.get(key))[key]);
        await chrome.scripting.insertCSS({ ...stylesheet, target });
        try {
          await chrome.scripting.executeScript({
            target, func: preferences => { globalThis.cyberpunkInitialPreferences = preferences; }, args: [value],
          });
          await chrome.scripting.executeScript({ target, files: ["settings.js", "display.js", "interaction.js", "overlay.js"] });
        } catch (error) {
          await chrome.scripting.removeCSS({ ...stylesheet, target }).catch(() => {});
          throw error;
        }
      }
      const current = await inspect(tabId).catch(() => null);
      if (current?.documentId !== page.documentId) return { status: "off" };
      enabled = current.result;
    }
    const status = enabled ? "on" : "off";
    await badge(tabId, status);
    return { status };
  } catch (error) {
    if (page) {
      const current = await inspect(tabId).catch(() => null);
      if (current?.documentId !== page.documentId) return { status: "off" };
      console.warn("Cyberpunk Overlay could not complete the action:", error);
      await badge(tabId, current.result ? "on" : "off").catch(() => {});
      return { status: current.result ? "on" : "off", error: true };
    }
    await badge(tabId, "unavailable").catch(() => {});
    return { status: "unavailable" };
  }
}

chrome.runtime.onMessage.addListener((request, sender, respond) => {
  if (sender.url !== chrome.runtime.getURL("popup.html") || !Number.isInteger(request?.tabId) ||
      !["status", "toggle", "preview"].includes(request.type)) return;
  serialize(request.tabId, () => act(request.tabId, request)).then(respond);
  return true;
});

chrome.commands.onCommand.addListener((command, tab) => {
  if (command === "toggle-overlay" && Number.isInteger(tab?.id)) {
    serialize(tab.id, () => act(tab.id, { type: "toggle" }));
  }
});

chrome.tabs.onUpdated.addListener((tabId, changes) => {
  if (changes.status === "loading") {
    serialize(tabId, () => badge(tabId, "off")).catch(() => {});
  }
});
