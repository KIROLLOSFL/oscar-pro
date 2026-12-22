/**
 * BadgeKit — status dots + tooltip + optional click. Color is never the only signal.
 * Confirm card: focus trap, Escape=Cancel, Enter=Confirm, aria labelled; never auto-write.
 * @global
 */
(function (global) {
  "use strict";

  const COLORS = {
    red: { bg: "#b42318", fg: "#fff", icon: "!" },
    amber: { bg: "#b54708", fg: "#fff", icon: "~" },
    blue: { bg: "#175cd3", fg: "#fff", icon: "i" },
    ok: { bg: "#027a48", fg: "#fff", icon: "ok" },
  };

  /** Tear down any open confirm (listeners included) before opening another. */
  let activeConfirmTeardown = null;

  function isEscapeKey(ev) {
    return ev.key === "Escape" || ev.key === "Esc" || ev.code === "Escape";
  }

  function ensureStyles(shadowOrDoc) {
    const root = shadowOrDoc;
    if (root.getElementById && root.getElementById("egg-badge-kit-css")) return;
    const style = document.createElement("style");
    style.id = "egg-badge-kit-css";
    style.textContent = `
      .egg-badge {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        margin-left: 6px;
        padding: 2px 6px;
        border: 0;
        border-radius: 3px;
        font: 600 11px/1.2 ui-sans-serif, system-ui, sans-serif;
        cursor: pointer;
        vertical-align: middle;
      }
      .egg-badge:focus-visible {
        outline: 2px solid #111;
        outline-offset: 2px;
      }
      .egg-badge[data-severity="ok"] { cursor: default; opacity: 0.85; }
      .egg-badge[data-confirmed="1"] { opacity: 0.75; }
      .egg-badge__icon {
        font-weight: 700;
        min-width: 1em;
        text-align: center;
      }
      .egg-badge__label { letter-spacing: 0.02em; }
      .egg-confirm {
        position: fixed;
        inset: 0;
        z-index: 2147483000;
        display: flex;
        align-items: center;
        justify-content: center;
        background: rgba(0,0,0,0.35);
      }
      .egg-confirm__card {
        background: #fff;
        color: #111;
        min-width: 280px;
        max-width: 420px;
        padding: 16px 18px;
        border-radius: 6px;
        box-shadow: 0 8px 28px rgba(0,0,0,0.2);
        font: 14px/1.4 ui-sans-serif, system-ui, sans-serif;
      }
      .egg-confirm__card h2 { margin: 0 0 8px; font-size: 16px; }
      .egg-confirm__hint { margin: 0 0 8px; color: #555; font-size: 12px; }
      .egg-confirm__row { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin: 12px 0; }
      .egg-confirm__row div { background: #f5f5f5; padding: 8px; border-radius: 4px; }
      .egg-confirm__actions { display: flex; gap: 8px; justify-content: flex-end; }
      .egg-confirm__actions button {
        font: 600 13px/1.2 ui-sans-serif, system-ui, sans-serif;
        padding: 8px 12px;
        border-radius: 4px;
        border: 1px solid #ccc;
        background: #fff;
        cursor: pointer;
      }
      .egg-confirm__actions button:focus-visible {
        outline: 2px solid #175cd3;
        outline-offset: 2px;
      }
      .egg-confirm__actions button[data-action="confirm"] {
        background: #111; color: #fff; border-color: #111;
      }
      .egg-confirm__actions button:disabled { opacity: 0.5; cursor: not-allowed; }
      .egg-confirm__status {
        margin: 0 0 8px;
        padding: 8px;
        background: #ecfdf3;
        border: 1px solid #abefc6;
        border-radius: 4px;
        color: #067647;
        font-size: 13px;
      }
    `;
    if (root.head) root.head.appendChild(style);
    else root.appendChild(style);
  }

  function focusableIn(root) {
    return Array.from(
      root.querySelectorAll(
        'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
      )
    ).filter((el) => !el.hasAttribute("disabled") && el.offsetParent !== null);
  }

  /**
   * @param {{
   *   severity: 'red'|'amber'|'blue'|'ok',
   *   label: string,
   *   ariaLabel: string,
   *   title?: string,
   *   testId?: string,
   *   confirmed?: boolean,
   *   onClick?: (ev: Event) => void
   * }} opts
   */
  function createBadge(opts) {
    ensureStyles(document);
    const sev = opts.severity || "blue";
    const palette = COLORS[sev] || COLORS.blue;
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "egg-badge";
    btn.dataset.severity = sev;
    btn.dataset.eggBadge = "1";
    if (opts.confirmed) btn.dataset.confirmed = "1";
    if (opts.testId) btn.setAttribute("data-testid", opts.testId);
    btn.setAttribute("aria-label", opts.ariaLabel || opts.label || "status");
    if (opts.title) btn.title = opts.title;

    btn.style.background = palette.bg;
    btn.style.color = palette.fg;

    const icon = document.createElement("span");
    icon.className = "egg-badge__icon";
    icon.setAttribute("aria-hidden", "true");
    icon.textContent = palette.icon;

    const label = document.createElement("span");
    label.className = "egg-badge__label";
    label.textContent = opts.label || sev.toUpperCase();

    btn.appendChild(icon);
    btn.appendChild(label);

    if (typeof opts.onClick === "function" && sev !== "ok") {
      btn.addEventListener("click", opts.onClick);
    } else if (sev === "ok") {
      btn.disabled = true;
    }
    return btn;
  }

  /**
   * Old-vs-new confirm card. Never writes; calls onConfirm only after explicit Confirm.
   * Product default (F2-ISS-06): MOA or doctor may Confirm; never auto-overwrite; no fake role gate.
   * @param {{
   *   title: string,
   *   chartValue: string|null,
   *   proposedValue: string|null,
   *   plainAction: string,
   *   host?: HTMLElement,
   *   alreadyConfirmed?: boolean,
   *   confirmOnce?: boolean,
   *   onConfirm: () => void,
   *   onCancel?: () => void
   * }} opts
   */
  function openConfirmCard(opts) {
    ensureStyles(document);
    if (typeof activeConfirmTeardown === "function") {
      activeConfirmTeardown({ silent: true });
      activeConfirmTeardown = null;
    }
    document.querySelectorAll("[data-testid='egg-confirm-card']").forEach((el) => el.remove());

    const previouslyFocused = document.activeElement;
    const confirmOnce = opts.confirmOnce !== false; // Card Molecule default

    const overlay = document.createElement("div");
    overlay.className = "egg-confirm";
    overlay.setAttribute("role", "dialog");
    overlay.setAttribute("aria-modal", "true");
    overlay.setAttribute("data-testid", "egg-confirm-card");
    overlay.setAttribute("data-egg-confirm-roles", "moa,doctor");
    overlay.setAttribute("data-egg-confirm-once", confirmOnce ? "1" : "0");
    overlay.tabIndex = -1;

    const card = document.createElement("div");
    card.className = "egg-confirm__card";

    const titleId = "egg-confirm-title";
    const descId = "egg-confirm-desc";
    const h2 = document.createElement("h2");
    h2.id = titleId;
    h2.textContent = opts.title || "Confirm version update";
    card.appendChild(h2);
    overlay.setAttribute("aria-labelledby", titleId);
    overlay.setAttribute("aria-describedby", descId);

    const p = document.createElement("p");
    p.id = descId;
    p.textContent = opts.plainAction || "Confirm before any chart change.";
    card.appendChild(p);

    const hint = document.createElement("p");
    hint.className = "egg-confirm__hint";
    hint.setAttribute("data-testid", "egg-confirm-role-hint");
    hint.textContent =
      "MOA or doctor may Confirm. Never auto-overwrites the chart. Escape cancels.";
    card.appendChild(hint);

    if (opts.alreadyConfirmed) {
      const status = document.createElement("div");
      status.className = "egg-confirm__status";
      status.setAttribute("data-testid", "egg-confirm-already");
      status.setAttribute("role", "status");
      status.textContent = "Already confirmed — Confirm is disabled (no second write).";
      card.appendChild(status);
    }

    const row = document.createElement("div");
    row.className = "egg-confirm__row";
    const oldBox = document.createElement("div");
    oldBox.innerHTML = `<strong>Chart now</strong><div data-testid="egg-confirm-old">${
      opts.chartValue != null && opts.chartValue !== "" ? opts.chartValue : "(empty)"
    }</div>`;
    const newBox = document.createElement("div");
    newBox.innerHTML = `<strong>Proposed</strong><div data-testid="egg-confirm-new">${
      opts.proposedValue != null && opts.proposedValue !== "" ? opts.proposedValue : "(empty)"
    }</div>`;
    row.appendChild(oldBox);
    row.appendChild(newBox);
    card.appendChild(row);

    const actions = document.createElement("div");
    actions.className = "egg-confirm__actions";
    const cancel = document.createElement("button");
    cancel.type = "button";
    cancel.textContent = "Cancel";
    cancel.setAttribute("data-testid", "egg-confirm-cancel");
    cancel.setAttribute("aria-label", "Cancel without changing the chart");
    const confirm = document.createElement("button");
    confirm.type = "button";
    confirm.dataset.action = "confirm";
    confirm.textContent = "Confirm";
    confirm.setAttribute("data-testid", "egg-confirm-submit");
    confirm.setAttribute("aria-label", "Confirm chart update");

    let closed = false;
    let appliedWrite = false;
    const already = Boolean(opts.alreadyConfirmed);

    if (already && confirmOnce) {
      confirm.disabled = true;
      confirm.setAttribute("aria-disabled", "true");
    }

    function restoreFocus() {
      if (previouslyFocused && typeof previouslyFocused.focus === "function") {
        try {
          previouslyFocused.focus();
        } catch (_) {
          /* ignore */
        }
      }
    }

    function teardown(optsTeardown) {
      if (closed) return;
      closed = true;
      document.removeEventListener("keydown", onKeyDown, true);
      overlay.removeEventListener("keydown", onKeyDown, true);
      if (activeConfirmTeardown === teardown) activeConfirmTeardown = null;
      if (overlay.isConnected) overlay.remove();
      if (!(optsTeardown && optsTeardown.silent)) restoreFocus();
    }

    function doCancel() {
      if (closed) return;
      if (opts.onCancel) opts.onCancel();
      teardown();
    }

    function doConfirm() {
      if (closed) return;
      // confirm_once / already applied → no-op (no second write)
      if (already || appliedWrite || confirm.disabled) {
        return;
      }
      appliedWrite = true;
      confirm.disabled = true;
      confirm.setAttribute("aria-disabled", "true");
      cancel.disabled = true;
      if (opts.onConfirm) opts.onConfirm();
      teardown();
    }

    function onKeyDown(ev) {
      if (closed || !overlay.isConnected) return;
      if (isEscapeKey(ev)) {
        ev.preventDefault();
        ev.stopPropagation();
        doCancel(); // Escape = Cancel, never writes
        return;
      }
      if (ev.key === "Enter" && !ev.shiftKey) {
        const t = ev.target;
        if (t === cancel) return;
        if (t === confirm || card.contains(t) || t === overlay) {
          if (!confirm.disabled) {
            ev.preventDefault();
            doConfirm();
          }
        }
        return;
      }
      if (ev.key === "Tab") {
        const list = focusableIn(card);
        if (!list.length) {
          ev.preventDefault();
          return;
        }
        const first = list[0];
        const last = list[list.length - 1];
        if (ev.shiftKey && document.activeElement === first) {
          ev.preventDefault();
          last.focus();
        } else if (!ev.shiftKey && document.activeElement === last) {
          ev.preventDefault();
          first.focus();
        }
      }
    }

    cancel.addEventListener("click", doCancel);
    confirm.addEventListener("click", doConfirm);
    document.addEventListener("keydown", onKeyDown, true);
    overlay.addEventListener("keydown", onKeyDown, true);
    activeConfirmTeardown = teardown;

    actions.appendChild(cancel);
    actions.appendChild(confirm);
    card.appendChild(actions);
    overlay.appendChild(card);

    const host = opts.host || document.body;
    host.appendChild(overlay);
    if (already && confirmOnce) cancel.focus();
    else confirm.focus();
    return overlay;
  }

  global.EggBadgeKit = { createBadge, openConfirmCard, COLORS };
})(typeof window !== "undefined" ? window : globalThis);
