const OVERLAY_ATTRIBUTE = "data-cyberpunk-dom-overlay";

chrome.action.onClicked.addListener(async (tab) => {
  if (typeof tab.id !== "number") {
    return;
  }

  try {
    const [result] = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: toggleCyberpunkOverlay,
      args: [OVERLAY_ATTRIBUTE],
    });

    const enabled = result && result.result === true;
    await chrome.action.setBadgeBackgroundColor({
      tabId: tab.id,
      color: enabled ? "#00e5ff" : "#10131f",
    });
    await chrome.action.setBadgeText({
      tabId: tab.id,
      text: enabled ? "ON" : "",
    });
    await chrome.action.setTitle({
      tabId: tab.id,
      title: enabled ? "Cyberpunk Mode is on" : "Toggle Cyberpunk Mode",
    });
  } catch (error) {
    console.warn("Cyberpunk Overlay could not be toggled on this page:", error);
    try {
      await chrome.action.setBadgeBackgroundColor({
        tabId: tab.id,
        color: "#e83e78",
      });
      await chrome.action.setBadgeText({ tabId: tab.id, text: "!" });
      await chrome.action.setTitle({
        tabId: tab.id,
        title: "Cyberpunk Mode is unavailable on this page",
      });
    } catch (badgeError) {
      console.warn("Cyberpunk Overlay could not update its action badge:", badgeError);
    }
  }
});

chrome.tabs.onUpdated.addListener((tabId, changeInfo) => {
  if (changeInfo.status !== "loading") {
    return;
  }

  chrome.action.setBadgeText({ tabId, text: "" }).catch((error) => {
    console.warn("Cyberpunk Overlay could not clear its navigation badge:", error);
  });
  chrome.action.setTitle({ tabId, title: "Toggle Cyberpunk Mode" }).catch((error) => {
    console.warn("Cyberpunk Overlay could not reset its navigation title:", error);
  });
});

function toggleCyberpunkOverlay(attributeName) {
  const root = document.documentElement;
  if (!root) {
    throw new Error("The page document has no root element.");
  }

  const active = root.getAttribute(attributeName) === "active";
  const styles = document.querySelectorAll("style[data-cyberpunk-overlay-style]");
  const huds = document.querySelectorAll("[data-cyberpunk-overlay-hud]");

  if (active) {
    root.removeAttribute(attributeName);
    styles.forEach((element) => element.remove());
    huds.forEach((element) => element.remove());
    return false;
  }

  styles.forEach((element) => element.remove());
  huds.forEach((element) => element.remove());

  const style = document.createElement("style");
  style.setAttribute("data-cyberpunk-overlay-style", "");
  style.textContent = `
    html[${attributeName}="active"] {
      color-scheme: dark;
      background-color: #090b13 !important;
      scrollbar-color: #00cfe8 #10131d;
    }

    html[${attributeName}="active"] body {
      background-color: #090b13 !important;
      color: #e7f3ff !important;
      accent-color: #00e5ff;
    }

    html[${attributeName}="active"] :is(
      main, article, aside, nav, header, footer, dialog, form, fieldset,
      table, thead, tbody, tr, td, th, blockquote, pre, details, summary
    ) {
      color: inherit;
    }

    html[${attributeName}="active"] :is(h1, h2, h3, h4, h5, h6, strong, b) {
      color: #f0f7ff;
      text-shadow: 0 0 12px rgb(0 229 255 / 14%);
    }

    html[${attributeName}="active"] :is(p, li, label, small, time, dd, dt, caption, figcaption, blockquote) {
      color: #c6d4e5;
    }

    html[${attributeName}="active"] a {
      color: #48eaff;
      text-decoration-color: rgb(255 60 172 / 70%);
      text-underline-offset: 0.18em;
    }

    html[${attributeName}="active"] a:hover {
      color: #ff63c3;
    }

    html[${attributeName}="active"] :is(button, input, textarea, select) {
      color: #eaf7ff;
      accent-color: #00e5ff;
    }

    html[${attributeName}="active"] :is(input, textarea, select) {
      color-scheme: dark;
      background-color: #111522;
      border-color: #287687;
      border-radius: 4px;
      box-shadow: inset 0 0 0 1px rgb(0 229 255 / 5%);
    }

    html[${attributeName}="active"] :is(input, textarea, select):focus {
      outline: 2px solid #00d9f5;
      outline-offset: 1px;
      box-shadow: 0 0 0 3px rgb(0 229 255 / 16%);
    }

    html[${attributeName}="active"] input::placeholder,
    html[${attributeName}="active"] textarea::placeholder {
      color: #9cacc2;
      opacity: 1;
    }

    html[${attributeName}="active"] ::selection {
      color: #071017;
      background: #00e5ff;
    }

    html[${attributeName}="active"] ::-webkit-scrollbar {
      width: 11px;
      height: 11px;
    }

    html[${attributeName}="active"] ::-webkit-scrollbar-track {
      background: #10131d;
    }

    html[${attributeName}="active"] ::-webkit-scrollbar-thumb {
      border: 2px solid #10131d;
      border-radius: 8px;
      background: linear-gradient(180deg, #00dff5, #e83eaa);
    }

    html[${attributeName}="active"]::before {
      position: fixed;
      z-index: 2147483645;
      pointer-events: none;
      inset: 0;
      content: "";
      opacity: 0.095;
      background:
        repeating-linear-gradient(
          to bottom,
          transparent 0,
          transparent 3px,
          rgb(0 0 0 / 62%) 4px
        ),
        radial-gradient(ellipse at center, transparent 52%, rgb(0 0 0 / 30%) 100%);
    }

    html[${attributeName}="active"] [data-cyberpunk-overlay-hud] {
      position: fixed;
      z-index: 2147483646;
      right: max(14px, env(safe-area-inset-right));
      bottom: max(14px, env(safe-area-inset-bottom));
      display: flex;
      align-items: center;
      gap: 9px;
      box-sizing: border-box;
      max-width: min(250px, calc(100vw - 28px));
      padding: 9px 12px;
      border: 1px solid rgb(0 229 255 / 55%);
      border-radius: 5px;
      color: #eafaff;
      background: rgb(8 13 24 / 92%);
      box-shadow: 0 0 18px rgb(0 229 255 / 17%), inset 0 0 16px rgb(0 229 255 / 5%);
      font: 600 10px/1.3 "Consolas", "SFMono-Regular", monospace;
      letter-spacing: 0.12em;
      text-transform: uppercase;
      pointer-events: none;
      animation: cyberpunk-overlay-entry 420ms steps(2, end) both;
    }

    html[${attributeName}="active"] [data-cyberpunk-overlay-hud]::after {
      width: 6px;
      height: 6px;
      flex: 0 0 6px;
      border-radius: 50%;
      background: #f5ed62;
      box-shadow: 0 0 9px #f5ed62;
      content: "";
    }

    @keyframes cyberpunk-overlay-entry {
      0% { opacity: 0; transform: translateY(5px) skewX(-5deg); }
      55% { opacity: 1; transform: translateY(-1px) skewX(2deg); }
      100% { opacity: 1; transform: translateY(0) skewX(0); }
    }

    @media (prefers-reduced-motion: reduce) {
      html[${attributeName}="active"] [data-cyberpunk-overlay-hud] {
        animation: none;
      }
    }
  `;

  root.setAttribute(attributeName, "active");
  root.appendChild(style);

  const hud = document.createElement("div");
  hud.setAttribute("data-cyberpunk-overlay-hud", "");
  hud.setAttribute("aria-hidden", "true");
  hud.textContent = "Cyberpunk mode / active";
  root.appendChild(hud);

  return true;
}
