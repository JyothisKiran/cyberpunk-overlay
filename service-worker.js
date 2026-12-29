importScripts("settings.js", "sketchbook-settings.js", "moonless-settings.js", "themes.js");

const { registry, available, key, normalize, normalizeRecord } = overlayThemes;
const queue = new Map();

function serialize(scope, operation) {
  const task = (queue.get(scope) ?? Promise.resolve()).then(operation);
  queue.set(scope, task);
  const cleanup = () => { if (queue.get(scope) === task) queue.delete(scope); };
  task.then(cleanup, cleanup);
  return task;
}

// All migrations and edits go through one writer. A delayed slider write
// updates only its own theme, even if a second popup has selected another one.
function configuration(edit) {
  return serialize(key, async () => {
    const stored = await chrome.storage.local.get([key, "preferences", "customPreferences"]);
    if (stored[key]?.version > overlayThemes.version) throw new Error("Unsupported settings version");
    const config = normalize(stored[key], stored);
    if (edit) edit(config);
    if (JSON.stringify(stored[key]) !== JSON.stringify(config)) {
      await chrome.storage.local.set({ [key]: config });
    }
    return config;
  });
}

chrome.runtime.onInstalled.addListener(() => configuration().catch(console.warn));

async function inspect(tabId) {
  const [result] = await chrome.scripting.executeScript({
    target: { tabId },
    func: () => globalThis.domOverlay?.id ?? null,
  });
  return result;
}

function stylesheet(target, theme) {
  return { target, files: theme.renderer.styles, origin: "USER" };
}

async function prepare(target, theme) {
  await chrome.scripting.insertCSS(stylesheet(target, theme));
  try {
    const files = [...theme.renderer.scripts, "themes.js", "runtime.js"];
    await chrome.scripting.executeScript({ target, files });
  } catch (error) {
    await chrome.scripting.removeCSS(stylesheet(target, theme)).catch(() => {});
    throw error;
  }
}

async function activate(target, theme, preferences) {
  await prepare(target, theme);
  try {
    await chrome.scripting.executeScript({
      target, func: value => { globalThis.domOverlayInitial = value; }, args: [preferences],
    });
    const [entry] = await chrome.scripting.executeScript({ target, files: [theme.renderer.entry] });
    if (entry?.result !== true) throw new Error("Overlay initialization failed");
  } catch (error) {
    await chrome.scripting.executeScript({
      target, func: () => { delete globalThis.domOverlayInitial; },
    }).catch(() => {});
    await chrome.scripting.removeCSS(stylesheet(target, theme)).catch(() => {});
    throw error;
  }
}

async function deactivate(target, theme) {
  try {
    await chrome.scripting.executeScript({ target, func: () => globalThis.domOverlay?.disable() });
  } finally {
    await chrome.scripting.removeCSS(stylesheet(target, theme));
  }
}

async function badge(tabId, status, themeId = null) {
  await Promise.all([
    chrome.action.setBadgeText({ tabId, text: status === "on" ? "ON" : status === "unavailable" ? "!" : "" }),
    chrome.action.setBadgeBackgroundColor({ tabId, color: status === "on" ? "#3867e8" : "#a33e52" }),
    chrome.action.setTitle({ tabId, title: status === "on" ? "DOM Overlay · " + registry[themeId].name :
      status === "unavailable" ? "DOM Overlay is unavailable on this page" : "DOM Overlay" }),
  ]);
  chrome.runtime.sendMessage({ type: "tab-status", tabId, status, themeId }).catch(() => {});
}

async function act(tabId, request) {
  let page;
  let config;
  try {
    if (request.type === "select") {
      config = await configuration(value => { value.selectedTheme = request.themeId; });
    } else if (request.type === "toggle" || request.type === "status") {
      config = await configuration();
    }
    page = await inspect(tabId);
    const target = { tabId, documentIds: [page.documentId] };
    let themeId = page.result;
    let played;
    if (request.type === "preview" && themeId && themeId === request.themeId) {
      const [preview] = await chrome.scripting.executeScript({
        target, func: kind => globalThis.domOverlay?.preview(kind), args: [request.kind],
      });
      played = preview.result === true;
    }
    const switching = request.type === "select" && themeId && themeId !== config.selectedTheme;
    if (request.type === "toggle" || switching) {
      if (themeId) await deactivate(target, registry[themeId]);
      if (!themeId || switching) {
        const id = config.selectedTheme;
        await activate(target, registry[id], config.themes[id].preferences);
      }
      const current = await inspect(tabId).catch(() => null);
      if (current?.documentId !== page.documentId) return { status: "off", config };
      themeId = current.result;
    }
    const status = themeId ? "on" : "off";
    await badge(tabId, status, themeId);
    return { status, themeId, config, played };
  } catch (error) {
    if (page) {
      const current = await inspect(tabId).catch(() => null);
      if (current?.documentId !== page.documentId) return { status: "off", config };
      console.warn("DOM Overlay could not complete the action:", error);
      const status = current.result ? "on" : "off";
      await badge(tabId, status, current.result).catch(() => {});
      return { status, themeId: current.result, config, error: true };
    }
    await badge(tabId, "unavailable").catch(() => {});
    return { status: "unavailable", config };
  }
}

chrome.runtime.onMessage.addListener((request, sender, respond) => {
  // Read only the packaged title. The page's CSP and network stay out of the image path.
  if (request?.type === "mugetsu-title" && sender.id === chrome.runtime.id && sender.frameId === 0) {
    fetch(chrome.runtime.getURL("assets/moonless/mugetsu-text.png"))
      .then(response => response.ok ? response.arrayBuffer() : null)
      .then(bytes => respond(bytes ? new Uint8Array(bytes).toBase64() : null))
      .catch(() => respond(null));
    return true;
  }
  // A partial injection can only request packaged dependencies for its own document.
  if (request?.type === "overlay-dependencies" && sender.id === chrome.runtime.id &&
      Number.isInteger(sender.tab?.id) && sender.frameId === 0 && sender.documentId) {
    const target = { tabId: sender.tab.id, documentIds: [sender.documentId] };
    if (!available(request.themeId)) return respond(false);
    prepare(target, registry[request.themeId]).then(() => respond(true), () => respond(false));
    return true;
  }
  if (sender.url !== chrome.runtime.getURL("popup.html")) return;
  if (request.type === "save") {
    const id = request.themeId;
    if (!available(id)) return respond({ error: true });
    configuration(config => {
      config.themes[id] = normalizeRecord(registry[id].model, request.record);
    }).then(() => respond({ saved: true }), () => respond({ error: true }));
    return true;
  }
  if (!Number.isInteger(request.tabId) || !["status", "toggle", "preview", "select"].includes(request.type)) return;
  if (request.type === "select" && !available(request.themeId)) return respond({ error: true });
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
