const model = cyberpunkSettings;
const el = id => document.getElementById(id);
const make = (tag, props) => Object.assign(document.createElement(tag), props);
const effectControls = new Map();
const optionControls = new Map();
const interactionControls = new Map();
const profileButtons = new Map();
const previewButtons = new Map();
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
  return chrome.storage.local.set({ [model.key]: preferences, customPreferences: custom ?? null }).catch(() => {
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
    if (!output) input.checked = preferences[name];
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
  for (const [name, { check, sliders }] of interactionControls) {
    const values = preferences.interactions[name];
    check.checked = values.enabled;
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
  for (const [name, button] of previewButtons) {
    button.disabled = busy || status !== "on" || (name in model.effects &&
      (!preferences.effects[name].enabled || preferences.effects[name].intensity === 0));
    if (name === "ripple") {
      const ripple = preferences.interactions.ripple;
      button.disabled ||= !ripple.enabled || !ripple.intensity;
    }
  }
}

async function request(type, kind) {
  const focused = document.activeElement;
  busy = true;
  renderStatus();
  try {
    if (type !== "status") await flush();
    const result = await chrome.runtime.sendMessage({ type, kind, tabId });
    status = result?.status ?? "unavailable";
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

async function init() {
  const [storage, [tab], commands] = await Promise.all([
    chrome.storage.local.get([model.key, "customPreferences"]), chrome.tabs.query({ active: true, currentWindow: true }),
    chrome.commands.getAll(),
  ]);
  preferences = model.normalize(storage[model.key]);
  if (preferences.profile === "Custom") custom = preferences;
  else if (storage.customPreferences?.profile === "Custom") custom = model.normalize(storage.customPreferences);
  tabId = tab?.id;
  el("binding").textContent = commands.find(item => item.name === "toggle-overlay")?.shortcut || "Unassigned";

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

  for (const [name, {label, controls}] of Object.entries(model.interactions)) {
    const group = make("div", { className: "interaction-group" });
    const header = make("div", { className: "option" });
    const [check, text] = checkbox(name, label);
    check.addEventListener("change", () => change(value => { value.interactions[name].enabled = check.checked; }));
    header.append(check, text);
    group.append(header);
    const sliders = [];
    for (const [field, [caption, min, max, unit]] of Object.entries(controls)) {
      const id = name + "-" + field;
      const [input, output] = slider(id, label + " " + caption, min, max,
        number => change(value => { value.interactions[name][field] = number; }, true));
      const row = make("div", { className: "option" });
      row.append(make("label", { htmlFor: id, textContent: caption }), input, output);
      group.append(row);
      sliders.push([field, input, output, unit]);
    }
    el("interaction-controls").append(group);
    interactionControls.set(name, { check, sliders });
  }

  for (const [name, label] of Object.entries({
    frequency: "Ambient frequency", duration: "Glitch duration",
    activation: "Activation animation", hud: "Floating HUD", ambient: "Ambient animations",
  })) {
    const row = make("div", { className: "option" });
    if (name === "frequency" || name === "duration") {
      const [input, output] = slider(name, label, name === "frequency" ? 0 : 180, name === "frequency" ? 100 : 420,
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

  for (const [name, kind, label] of [
    ["chromatic", "drift", "Chromatic aberration"], ["fracture", "tear", "Fractured displacement"],
    ["signal", "wave", "Signal distortion"], ["pixels", "corruption", "Pixel corruption"],
    ["combined", "combined", "Combined glitch"], ["activation", "activation", "Full activation"],
    ["ripple", "ripple", "DOM ripple"],
  ]) {
    const button = make("button", { type: "button", textContent: label });
    button.addEventListener("click", () => request("preview", kind));
    previewButtons.set(name, button);
    el("previews").append(button);
  }

  for (const button of document.querySelectorAll("[data-view]")) {
    button.addEventListener("click", () => {
      for (const view of document.querySelectorAll("[data-view]")) {
        view.setAttribute("aria-pressed", String(view === button));
        el(view.dataset.view).hidden = view !== button;
      }
      showNotice();
    });
  }
  el("toggle").addEventListener("click", () => request("toggle"));
  el("restore").addEventListener("click", () => {
    preferences = model.preset("Overdrive");
    custom = undefined;
    save();
    showNotice("Defaults restored.");
  });
  el("shortcut").addEventListener("click", () => chrome.tabs.create({ url: "chrome://extensions/shortcuts" }));
  window.addEventListener("pagehide", flush);
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== "local" || dirty || !Object.hasOwn(changes, model.key)) return;
    preferences = model.normalize(changes[model.key].newValue);
    if (preferences.profile === "Custom") custom = preferences;
    else if (changes.customPreferences) {
      const saved = changes.customPreferences.newValue;
      custom = saved?.profile === "Custom" ? model.normalize(saved) : undefined;
    }
    render();
  });
  chrome.runtime.onMessage.addListener(message => {
    if (message.type !== "tab-status" || message.tabId !== tabId) return;
    status = message.status;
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
