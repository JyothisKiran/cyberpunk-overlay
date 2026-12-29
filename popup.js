const { registry, available, key, normalize } = overlayThemes;
const el = id => document.getElementById(id);
const make = (tag, props) => Object.assign(document.createElement(tag), props);
const effectControls = new Map();
const optionControls = new Map();
const interactionControls = new Map();
const profileButtons = new Map();
const previewButtons = new Map();
const themeButtons = new Map();
let model;
let themeId;
let activeTheme;
let currentConfig;
let preferences;
let custom;
let tabId;
let status = "checking";
let busy = false;
let dirty = false;
let timer;

function showNotice(message = "") {
  el("notice").textContent = message;
}

function flush() {
  clearTimeout(timer);
  if (!dirty) return Promise.resolve();
  dirty = false;
  const record = { preferences, customPreferences: custom ?? null };
  return chrome.runtime.sendMessage({ type: "save", themeId, record }).then(result => {
    if (!result?.saved) throw Error("Settings write failed");
  }).catch(() => {
    showNotice("The settings could not be saved.");
  });
}

function change(update, delay = false) {
  preferences = model.normalize({ ...preferences, profile: "Custom" });
  update(preferences);
  custom = preferences;
  save(delay);
}

function save(delay = false) {
  dirty = true;
  render();
  clearTimeout(timer);
  if (delay) timer = setTimeout(flush, 90);
  else flush();
}

function render() {
  for (const [id, button] of themeButtons) {
    button.setAttribute("aria-pressed", String(id === themeId));
    button.querySelector(".state").textContent = !available(id) ? "Coming soon" : id === themeId ? "Selected" : "Select";
  }
  for (const [name, button] of profileButtons) button.setAttribute("aria-pressed", String(preferences.profile === name));
  for (const [name, { check, range, output }] of effectControls) {
    const { enabled, intensity } = preferences.effects[name];
    check.checked = enabled;
    range.disabled = !enabled;
    range.value = intensity;
    range.setAttribute("aria-valuetext", intensity + " percent");
    output.value = intensity + "%";
  }
  for (const [name, { input, output }] of optionControls) {
    if (input.tagName === "SELECT") input.value = preferences[name];
    else if (!output) input.checked = preferences[name];
    else {
      input.value = preferences[name];
      output.value = name === "frequency" ? preferences[name] + "%" : preferences[name] + " ms";
      if (name === "duration") input.setAttribute("aria-valuetext", preferences.duration + " milliseconds");
      if (name === "frequency") {
        const [min, max] = model.interval(preferences.frequency);
        input.setAttribute("aria-valuetext", (min/1000).toFixed(1) + " to " + (max/1000).toFixed(1) + " seconds");
      }
    }
  }
  for (const [name, { check, sliders, panel }] of interactionControls) {
    const values = preferences.interactions[name];
    check.checked = values.enabled;
    if (name === "mugetsu") {
      panel.hidden = !values.enabled;
      el("mugetsu-state").textContent = values.enabled ? "ON" : "OFF";
      el("mugetsu-shake").checked = values.shake;
    }
    if (name === "slash") panel.hidden = preferences.interactions.mugetsu.enabled;
    for (const [field, input, output, unit] of sliders) {
      input.disabled = !values.enabled;
      input.value = values[field];
      output.value = values[field] + unit;
      const units = { "%": " percent", " ms": " milliseconds", " px": " pixels" };
      input.setAttribute("aria-valuetext", values[field] + units[unit]);
    }
  }
  renderStatus();
}

function renderStatus() {
  el("status").textContent = { checking: "Checking tab", on: "Overlay active", off: "Overlay inactive",
    unavailable: "Unavailable on this page" }[status];
  el("toggle").disabled = busy || !["on", "off"].includes(status);
  el("toggle").setAttribute("aria-checked", String(status === "on"));
  el("tab-theme").textContent = activeTheme ? "Current tab · " + registry[activeTheme].name : "Current tab";
  for (const [id, button] of themeButtons) button.disabled = !available(id) || busy;
  for (const [name, button] of previewButtons) {
    button.disabled = busy || status !== "on" || activeTheme !== themeId || (name in model.effects &&
      (!preferences.effects[name].enabled || preferences.effects[name].intensity === 0));
    if (Object.hasOwn(model.interactions, name)) {
      const interaction = preferences.interactions[name];
      button.disabled ||= !interaction.enabled || !interaction.intensity;
      if (name === "slash") button.disabled ||= preferences.interactions.mugetsu.enabled;
    }
  }
}

async function request(type, kind, id = themeId) {
  const focused = document.activeElement;
  busy = true;
  renderStatus();
  try {
    if (type !== "status") await flush();
    const result = await chrome.runtime.sendMessage({ type, kind, tabId, themeId: id });
    if (result?.config) applyConfig(result.config, result.themeId);
    status = result?.status ?? "unavailable";
    activeTheme = result?.themeId;
    if (result?.error) showNotice("The action could not be completed.");
    else if (type === "preview") showNotice(result.played ? "Preview sent to the page." :
      "Preview paused. Check enabled effects, text selection, reduced motion, or an ongoing effect.");
    else showNotice();
  } catch {
    status = "unavailable";
    showNotice("Chrome could not access this tab.");
  } finally {
    busy = false;
    renderStatus();
    if (document.activeElement === document.body && focused instanceof HTMLButtonElement && !focused.disabled) {
      focused.focus({ preventScroll: true });
    }
  }
}

function checkbox(name, label) {
  const input = make("input", { type: "checkbox", id: name });
  const text = make("label", { htmlFor: name, textContent: label });
  return [input, text];
}

function slider(name, label, min, max, onInput) {
  const input = make("input", { type: "range", id: name, min, max });
  input.setAttribute("aria-label", label);
  const output = make("output");
  output.setAttribute("for", name);
  output.setAttribute("aria-hidden", "true");
  input.addEventListener("input", () => onInput(Number(input.value)));
  input.addEventListener("change", flush);
  return [input, output];
}

function applyConfig(config, current = activeTheme) {
  currentConfig = config;
  const id = available(current) ? current : config.selectedTheme;
  if (id !== themeId) {
    themeId = id;
    model = registry[id].model;
    buildControls();
  }
  const record = config.themes[id];
  preferences = record.preferences;
  custom = record.customPreferences;
  render();
}

function buildControls() {
  for (const controls of [profileButtons, effectControls, interactionControls, optionControls, previewButtons]) {
    controls.clear();
  }
  for (const name of ["profiles", "effects", "interaction-controls", "signature-controls", "timing", "previews"]) el(name).replaceChildren();
  el("signature").hidden = !model.interactions.slash;
  el("profiles-label").textContent = registry[themeId].name + " · Effect preset";
  el("timing-group").hidden = !Object.keys(model.options).length;
  el("interactions").open = themeId !== "cyberpunk";
  el("preview").dataset.theme = themeId;
  el("preview-description").textContent = "Preview " + registry[themeId].name + " effects on the current tab.";

  for (const name of [...Object.keys(model.profiles), "Custom"]) {
    const button = make("button", { type: "button", textContent: name });
    button.addEventListener("click", () => {
      preferences = name === "Custom" ? (custom ?? model.normalize({ ...preferences, profile: "Custom" })) : model.preset(name);
      save();
    });
    profileButtons.set(name, button);
    el("profiles").append(button);
  }

  for (const [name, label] of Object.entries(model.effects)) {
    const row = make("div", { className: "effect" });
    const [check, text] = checkbox(name, label);
    const [range, output] = slider(name + "-strength", label + " intensity", 0, 100,
      intensity => change(value => { value.effects[name].intensity = intensity; }, true));
    check.addEventListener("change", () => change(value => { value.effects[name].enabled = check.checked; }));
    row.append(check, text, range, output);
    el("effects").append(row);
    effectControls.set(name, { check, range, output });
  }

  for (const [name, [label, choices]] of Object.entries(model.choices ?? {})) {
    const row = make("div", { className: "option choice" });
    const input = make("select", { id: name });
    for (const [value, textContent] of Object.entries(choices)) input.append(make("option", { value, textContent }));
    input.addEventListener("change", () => change(value => { value[name] = input.value; }));
    row.append(make("label", { htmlFor: name, textContent: label }), input);
    el("effects").append(row);
    optionControls.set(name, { input });
  }

  for (const [name, {label, controls}] of Object.entries(model.interactions)) {
    const group = make("div", { className: "interaction-group" });
    const header = make("div", { className: "option" });
    const [check, text] = checkbox(name, label);
    check.addEventListener("change", () => change(value => { value.interactions[name].enabled = check.checked; }));
    header.append(check, text);
    const panel = make("div");
    if (name === "mugetsu") {
      header.classList.add("mugetsu-switch");
      check.setAttribute("role", "switch");
      header.append(make("strong", { id: "mugetsu-state", ariaHidden: "true" }));
      const row = make("div", { className: "option" });
      const [shake, label] = checkbox("mugetsu-shake", "Micro-shake");
      shake.addEventListener("change", () => change(value => { value.interactions.mugetsu.shake = shake.checked; }));
      row.append(shake, label);
      panel.append(row);
    }
    group.append(header, panel);
    const sliders = [];
    for (const [field, [caption, min, max, unit]] of Object.entries(controls)) {
      const id = name + "-" + field;
      const [input, output] = slider(id, label + " " + caption, min, max,
        number => change(value => { value.interactions[name][field] = number; }, true));
      const row = make("div", { className: "option" });
      row.append(make("label", { htmlFor: id, textContent: caption }), input, output);
      panel.append(row);
      sliders.push([field, input, output, unit]);
    }
    if (name === "mugetsu") el("signature-controls").prepend(group);
    else el(name === "slash" ? "signature-controls" : "interaction-controls").append(group);
    interactionControls.set(name, { check, sliders, panel: name === "slash" ? group : panel });
  }

  for (const [name, [label, min, max]] of Object.entries(model.options)) {
    const row = make("div", { className: "option" });
    if (Number.isFinite(min)) {
      const [input, output] = slider(name, label, min, max,
        number => change(value => { value[name] = number; }, true));
      row.append(make("label", { htmlFor: name, textContent: label }), input, output);
      optionControls.set(name, { input, output });
    } else {
      const [input, text] = checkbox(name, label);
      input.addEventListener("change", () => change(value => { value[name] = input.checked; }));
      row.append(input, text);
      optionControls.set(name, { input });
    }
    el("timing").append(row);
  }

  for (const [name, kind, label] of model.previews) {
    const button = make("button", { type: "button", textContent: label });
    button.addEventListener("click", () => request("preview", kind));
    previewButtons.set(name, button);
    el("previews").append(button);
  }
}

async function init() {
  const [storage, [tab], commands] = await Promise.all([
    chrome.storage.local.get([key, "preferences", "customPreferences"]),
    chrome.tabs.query({ active: true, currentWindow: true }), chrome.commands.getAll(),
  ]);
  tabId = tab?.id;
  el("binding").textContent = commands.find(item => item.name === "toggle-overlay")?.shortcut || "Unassigned";
  for (const theme of Object.values(registry)) {
    const button = make("button", { type: "button", className: "theme-card", disabled: !available(theme.id) });
    button.dataset.theme = theme.id;
    const art = make("span", { className: "art " + theme.preview });
    art.setAttribute("aria-hidden", "true");
    const content = make("span", { className: "theme-copy" });
    content.append(make("strong", { textContent: theme.name }), make("span", { textContent: theme.description }));
    const state = make("span", { className: "state" });
    button.append(art, content, state);
    button.addEventListener("click", () => request("select", undefined, theme.id));
    themeButtons.set(theme.id, button);
    el("themes").append(button);
  }
  applyConfig(normalize(storage[key], storage));
  const views = [...document.querySelectorAll("[data-view]")];
  for (const button of views) {
    button.addEventListener("click", () => {
      for (const view of views) {
        view.setAttribute("aria-selected", String(view === button));
        view.tabIndex = view === button ? 0 : -1;
        el(view.dataset.view).hidden = view !== button;
      }
      el("restore").hidden = button.dataset.view !== "tune";
      showNotice();
    });
    button.addEventListener("keydown", event => {
      const i = views.indexOf(button);
      const index = { ArrowLeft: (i + views.length - 1) % views.length, ArrowRight: (i + 1) % views.length,
        Home: 0, End: views.length - 1 }[event.key];
      if (index === undefined) return;
      event.preventDefault();
      views[index].focus();
      views[index].click();
    });
  }
  el("toggle").addEventListener("click", () => request("toggle"));
  el("restore").addEventListener("click", () => {
    preferences = model.preset(model.defaultProfile);
    custom = undefined;
    save();
    showNotice("Defaults restored.");
  });
  el("shortcut").addEventListener("click", () => chrome.tabs.create({ url: "chrome://extensions/shortcuts" }));
  window.addEventListener("pagehide", flush);
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== "local" || dirty || !Object.hasOwn(changes, key)) return;
    applyConfig(normalize(changes[key].newValue));
  });
  chrome.runtime.onMessage.addListener(message => {
    if (message.type !== "tab-status" || message.tabId !== tabId) return;
    status = message.status;
    activeTheme = message.themeId;
    if (!dirty && themeId !== (activeTheme ?? currentConfig.selectedTheme)) {
      applyConfig(currentConfig);
    }
    renderStatus();
  });
  chrome.tabs.onUpdated.addListener((id, changes) => {
    if (id === tabId && changes.status === "complete" && !busy) request("status");
  });
  render();
  if (Number.isInteger(tabId)) await request("status");
  else { status = "unavailable"; renderStatus(); }
}

init().catch(() => {
  el("status").textContent = "Control panel unavailable";
  showNotice("Reopen the popup to try again.");
});
