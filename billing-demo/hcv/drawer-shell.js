/**
 * DrawerShell — single right-side drawer in shadow DOM. Coats are panels later.
 * @global
 */
(function (global) {
  "use strict";

  const HOST_ID = "egg-drawer-host";

  function ensureDrawer() {
    let host = document.getElementById(HOST_ID);
    if (host) return host;

    host = document.createElement("div");
    host.id = HOST_ID;
    host.setAttribute("data-testid", "egg-drawer-host");
    host.style.cssText = "all: initial; position: fixed; inset: 0; pointer-events: none; z-index: 2147482000;";
    document.documentElement.appendChild(host);

    const shadow = host.attachShadow({ mode: "open" });
    const style = document.createElement("style");
    style.textContent = `
      :host { all: initial; }
      .egg-drawer {
        pointer-events: auto;
        position: fixed;
        top: 0;
        right: 0;
        width: min(360px, 92vw);
        height: 100vh;
        background: #fafafa;
        color: #111;
        border-left: 1px solid #d0d0d0;
        box-shadow: -4px 0 24px rgba(0,0,0,0.08);
        transform: translateX(100%);
        transition: transform 160ms ease;
        display: flex;
        flex-direction: column;
        font: 14px/1.4 ui-sans-serif, system-ui, sans-serif;
      }
      .egg-drawer[data-open="true"] { transform: translateX(0); }
      .egg-drawer__chrome {
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding: 12px 14px;
        border-bottom: 1px solid #e5e5e5;
        background: #fff;
      }
      .egg-drawer__title { font-weight: 700; font-size: 13px; letter-spacing: 0.02em; }
      .egg-drawer__close {
        border: 1px solid #ccc;
        background: #fff;
        border-radius: 4px;
        padding: 4px 8px;
        cursor: pointer;
        font: 600 12px/1 ui-sans-serif, system-ui, sans-serif;
      }
      .egg-drawer__shortcuts {
        display: flex;
        gap: 6px;
        padding: 8px 12px;
        border-bottom: 1px solid #eee;
        background: #fff;
      }
      .egg-drawer__shortcuts button {
        font: 600 11px/1.2 ui-sans-serif, system-ui, sans-serif;
        padding: 6px 8px;
        border-radius: 3px;
        border: 1px solid #ccc;
        background: #f7f7f7;
        cursor: pointer;
      }
      .egg-drawer__body {
        flex: 1;
        padding: 16px;
        overflow: auto;
        color: #444;
      }
      .egg-drawer__empty { margin: 0; }
    `;
    shadow.appendChild(style);

    const drawer = document.createElement("aside");
    drawer.className = "egg-drawer";
    drawer.setAttribute("data-testid", "egg-drawer");
    drawer.setAttribute("aria-label", "Egg clinic tools drawer");
    drawer.dataset.open = "false";

    const chrome = document.createElement("div");
    chrome.className = "egg-drawer__chrome";
    const title = document.createElement("div");
    title.className = "egg-drawer__title";
    title.textContent = "Egg shell";
    const close = document.createElement("button");
    close.type = "button";
    close.className = "egg-drawer__close";
    close.setAttribute("data-testid", "egg-drawer-close");
    close.setAttribute("aria-label", "Close drawer");
    close.textContent = "Close";
    close.addEventListener("click", () => setOpen(false));
    chrome.appendChild(title);
    chrome.appendChild(close);

    const shortcuts = document.createElement("div");
    shortcuts.className = "egg-drawer__shortcuts";
    shortcuts.setAttribute("data-testid", "egg-drawer-shortcuts");
    shortcuts.setAttribute("data-egg-mount", "shortcut-strip");

    const body = document.createElement("div");
    body.className = "egg-drawer__body";
    body.setAttribute("data-testid", "egg-drawer-body");
    const empty = document.createElement("p");
    empty.className = "egg-drawer__empty";
    empty.textContent = "No coat panels yet. M1 will add Codes / Cards / Stale here.";
    body.appendChild(empty);

    drawer.appendChild(chrome);
    drawer.appendChild(shortcuts);
    drawer.appendChild(body);
    shadow.appendChild(drawer);

    host._eggDrawer = drawer;
    host._eggShortcuts = shortcuts;
    host._eggBody = body;
    return host;
  }

  function setOpen(open) {
    const host = ensureDrawer();
    host._eggDrawer.dataset.open = open ? "true" : "false";
    host.style.pointerEvents = open ? "auto" : "none";
    if (!open) host.style.pointerEvents = "none";
    // Keep host non-blocking when closed; drawer itself still pointer-events auto when open
    host.style.pointerEvents = "none";
    host._eggDrawer.style.pointerEvents = open ? "auto" : "none";
  }

  function isOpen() {
    const host = document.getElementById(HOST_ID);
    return Boolean(host && host._eggDrawer && host._eggDrawer.dataset.open === "true");
  }

  function addShortcut({ id, label, testId, onClick }) {
    const host = ensureDrawer();
    let btn = host._eggShortcuts.querySelector(`[data-shortcut-id="${id}"]`);
    if (!btn) {
      btn = document.createElement("button");
      btn.type = "button";
      btn.dataset.shortcutId = id;
      if (testId) btn.setAttribute("data-testid", testId);
      btn.textContent = label;
      host._eggShortcuts.appendChild(btn);
    }
    btn.setAttribute("aria-label", label);
    if (typeof onClick === "function") {
      btn.onclick = onClick;
    }
    return btn;
  }

  function setBody(nodeOrText) {
    const host = ensureDrawer();
    host._eggBody.innerHTML = "";
    if (typeof nodeOrText === "string") {
      const p = document.createElement("p");
      p.textContent = nodeOrText;
      host._eggBody.appendChild(p);
    } else if (nodeOrText) {
      host._eggBody.appendChild(nodeOrText);
    }
  }

  global.EggDrawerShell = { ensureDrawer, setOpen, isOpen, addShortcut, setBody };
})(typeof window !== "undefined" ? window : globalThis);
