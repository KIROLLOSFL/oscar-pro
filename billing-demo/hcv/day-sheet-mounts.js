/**
 * Day-sheet BadgeKit mounts — F2 stubs from synthetic flag payload.
 * Sidecar WS owned by API Spine; fixture mode loads local JSON only.
 * Closes F2-ISS-01…05 UI gaps; ISS-06 = MOA|doctor may Confirm, no fake role gate.
 * @global
 */
(function (global) {
  "use strict";

  const STATE = {
    flagsByAppt: new Map(),
    filterFlaggedOnly: false,
    confirmWrites: [], // audit of confirm clicks only — no PHI fields stored
    confirmedAppts: new Set(),
    flaggedCount: 0,
  };

  function telem(payload) {
    try {
      if (typeof chrome !== "undefined" && chrome.runtime && chrome.runtime.sendMessage) {
        chrome.runtime.sendMessage({ type: "egg.telemetry", ...payload });
      }
    } catch (_) {
      /* ignore */
    }
  }

  function loadInlineFlags() {
    const el = document.getElementById("egg-hcv-flags");
    if (!el) return null;
    try {
      return JSON.parse(el.textContent);
    } catch (err) {
      telem({ event: "flags_parse_error", error: String(err && err.message) });
      return null;
    }
  }

  function clearIdleBanners() {
    document
      .querySelectorAll(
        "[data-testid='egg-day-empty'], [data-testid='egg-hcv-unavailable'], [data-testid='egg-cards-empty']"
      )
      .forEach((el) => el.remove());
  }

  function showBanner(testId, text, tone) {
    let chip = document.querySelector(`[data-testid='${testId}']`);
    if (!chip) {
      chip = document.createElement("div");
      chip.setAttribute("data-testid", testId);
      chip.setAttribute("role", "status");
      const colors =
        tone === "warn"
          ? "background:#fff4ed;border:1px solid #f9dbaf;color:#b54708;"
          : tone === "info"
            ? "background:#eff8ff;border:1px solid #b2ddff;color:#175cd3;"
            : "background:#f5f5f5;border:1px solid #ddd;color:#333;";
      chip.style.cssText =
        "margin:8px 0;padding:8px 10px;" +
        colors +
        "font:13px/1.3 ui-sans-serif,system-ui,sans-serif;";
      const root = document.querySelector("#egg-fixture-day-sheet") || document.body;
      root.prepend(chip);
    }
    chip.textContent = text;
    return chip;
  }

  function showSidecarDown() {
    showBanner(
      "egg-hcv-unavailable",
      "Health-card check unavailable — appointments still usable.",
      "warn"
    );
  }

  function showEmptyDay() {
    showBanner(
      "egg-day-empty",
      "No appointments on this day sheet. Egg shell idle — no badges mounted.",
      "muted"
    );
  }

  async function loadFlags() {
    const forcedDown =
      document.documentElement.getAttribute("data-egg-sidecar") === "down" ||
      document.documentElement.getAttribute("data-egg-flags-mode") === "down";
    if (forcedDown) {
      showSidecarDown();
      return null;
    }

    const inline = loadInlineFlags();
    if (inline && Array.isArray(inline.flags)) return inline.flags;

    const url = document.documentElement.getAttribute("data-egg-flags-url");
    if (!url) return [];

    try {
      const res = await fetch(url, { cache: "no-store" });
      if (!res.ok) throw new Error("flags_http_" + res.status);
      const data = await res.json();
      return Array.isArray(data.flags) ? data.flags : [];
    } catch (err) {
      telem({ event: "flags_fetch_error", error: String(err && err.message) });
      showSidecarDown();
      return null;
    }
  }

  function ariaFor(flag) {
    const reasons = (flag.reason_codes || []).join(", ");
    const actions = (flag.plain_actions || []).join(" ");
    return `Health card ${flag.severity}: ${flag.badge_label}. ${reasons}. ${actions}`.trim();
  }

  function titleFor(flag) {
    const parts = [];
    if (flag.reason_codes && flag.reason_codes.length) parts.push(flag.reason_codes.join(", "));
    if (flag.plain_actions && flag.plain_actions.length) parts.push(flag.plain_actions.join(" "));
    return parts.join(" — ") || flag.badge_label;
  }

  function applyFilter() {
    const rows = document.querySelectorAll("[data-egg-appointment-id]");
    let visibleFlagged = 0;
    rows.forEach((row) => {
      const id = row.getAttribute("data-egg-appointment-id");
      const flag = STATE.flagsByAppt.get(id);
      const flagged = flag && flag.severity && flag.severity !== "ok";
      if (STATE.filterFlaggedOnly && !flagged) {
        row.hidden = true;
      } else {
        row.hidden = false;
        if (flagged) visibleFlagged += 1;
      }
    });

    const emptyMsg = document.querySelector("[data-testid='egg-cards-empty']");
    if (STATE.filterFlaggedOnly && STATE.flaggedCount === 0) {
      showBanner("egg-cards-empty", "No flagged health cards today.", "info");
    } else if (STATE.filterFlaggedOnly && visibleFlagged === 0 && STATE.flaggedCount > 0) {
      showBanner("egg-cards-empty", "No flagged rows match this filter.", "info");
    } else if (emptyMsg) {
      emptyMsg.remove();
    }
  }

  function updateCardsShortcutEnabled() {
    const buttons = document.querySelectorAll(
      "[data-testid='egg-shortcut-cards-page'], [data-testid='egg-shortcut-cards']"
    );
    buttons.forEach((btn) => {
      if (STATE.flaggedCount === 0) {
        btn.disabled = true;
        btn.setAttribute("aria-disabled", "true");
        btn.setAttribute(
          "aria-label",
          "Cards filter unavailable — no flagged health cards today"
        );
        btn.title = "No flagged cards today";
      } else {
        btn.disabled = false;
        btn.removeAttribute("aria-disabled");
        btn.setAttribute("aria-label", "Filter to flagged health cards");
        btn.title = "";
      }
    });
  }

  function onCardsToggle() {
    if (STATE.flaggedCount === 0) {
      // F2-ISS-05: zero flags — do not hide the schedule; show empty copy
      STATE.filterFlaggedOnly = false;
      applyFilter();
      showBanner("egg-cards-empty", "No flagged health cards today.", "info");
      global.EggDrawerShell.setOpen(true);
      global.EggDrawerShell.setBody("No flagged health cards today. Schedule stays fully visible.");
      return;
    }
    STATE.filterFlaggedOnly = !STATE.filterFlaggedOnly;
    applyFilter();
    global.EggDrawerShell.setOpen(true);
    global.EggDrawerShell.setBody(
      STATE.filterFlaggedOnly
        ? "Showing flagged appointments only. Click Cards again to show all."
        : "Showing all appointments."
    );
  }

  function mountBadge(row, flag, host) {
    const mount =
      row.querySelector("[data-egg-mount='appointment-badge']") ||
      (() => {
        const span = document.createElement("span");
        span.setAttribute("data-egg-mount", "appointment-badge");
        row.appendChild(span);
        return span;
      })();

    mount.innerHTML = "";
    if (!flag || flag.severity === "ok") {
      return;
    }

    const apptId = String(flag.appointment_id);
    const already = STATE.confirmedAppts.has(apptId);

    const badge = global.EggBadgeKit.createBadge({
      severity: flag.severity,
      label: already ? "DONE" : flag.badge_label || flag.severity.toUpperCase(),
      ariaLabel: already
        ? ariaFor(flag) + " Already confirmed."
        : ariaFor(flag),
      title: titleFor(flag),
      testId: `egg-badge-${flag.appointment_id}`,
      confirmed: already,
      onClick: () => {
        const confirm = flag.confirm;
        if (confirm && confirm.require_confirm) {
          const confirmOnce = confirm.confirm_once !== false;
          const doubleConfirm = confirm.double_confirm || "noop";
          global.EggBadgeKit.openConfirmCard({
            title: "Confirm health-card update",
            chartValue: confirm.chart_value,
            proposedValue: confirm.proposed_value,
            plainAction:
              (flag.plain_actions && flag.plain_actions[0]) || "Confirm before chart update.",
            host: host || document.body,
            alreadyConfirmed: STATE.confirmedAppts.has(apptId),
            confirmOnce: confirmOnce,
            onConfirm: () => {
              // Card Molecule: confirm_once + double_confirm=noop — never re-apply
              if (confirmOnce && STATE.confirmedAppts.has(apptId)) {
                return;
              }
              if (doubleConfirm === "noop" && STATE.confirmedAppts.has(apptId)) {
                return;
              }
              STATE.confirmedAppts.add(apptId);
              STATE.confirmWrites.push({
                appointment_id: flag.appointment_id,
                field: confirm.field,
                at: Date.now(),
                auto_overwrite: false,
                confirm_once: confirmOnce,
              });
              row.setAttribute("data-egg-confirm-applied", "1");
              mountBadge(row, flag, host);
              telem({
                event: "confirm_applied",
                mount: "daySheet.appointmentBadge",
              });
            },
          });
        } else {
          global.EggDrawerShell.setOpen(true);
          global.EggDrawerShell.setBody(
            titleFor(flag) || "Flagged appointment — no version change proposed."
          );
        }
      },
    });
    mount.appendChild(badge);
  }

  function ensurePageCardsShortcut(strip) {
    if (!strip) return;
    let pageBtn = strip.querySelector("[data-testid='egg-shortcut-cards-page']");
    if (!pageBtn) {
      pageBtn = document.createElement("button");
      pageBtn.type = "button";
      pageBtn.textContent = "Cards";
      pageBtn.setAttribute("data-testid", "egg-shortcut-cards-page");
      pageBtn.setAttribute("aria-label", "Filter to flagged health cards");
      pageBtn.style.cssText =
        "font:600 12px/1.2 ui-sans-serif,system-ui,sans-serif;padding:6px 10px;margin-right:6px;cursor:pointer;";
      pageBtn.addEventListener("click", onCardsToggle);
      strip.prepend(pageBtn);
    }
    updateCardsShortcutEnabled();
  }

  async function mountDaySheet(hostInfo) {
    const { variant, screen } = hostInfo;
    if (screen !== "day_sheet") return { mounted: 0 };

    clearIdleBanners();

    const rows = global.EggMountRegistry.queryAll(variant, screen, "daySheet.appointmentRow");
    const confirmHost =
      global.EggMountRegistry.query(variant, screen, "daySheet.confirmHost") || document.body;

    // F2-ISS-01: zero appointments — idle, no crash
    if (!rows.length) {
      showEmptyDay();
      global.EggDrawerShell.ensureDrawer();
      ensurePageCardsShortcut(
        global.EggMountRegistry.query(variant, screen, "daySheet.shortcutStrip") ||
          document.querySelector("[data-egg-mount='shortcut-strip']")
      );
      STATE.flaggedCount = 0;
      updateCardsShortcutEnabled();
      telem({ event: "day_sheet_empty_idle", variant, screen });
      return { mounted: 0, empty: true };
    }

    const flags = await loadFlags();
    if (flags === null) {
      // F2-ISS-04: sidecar down — schedule rows remain; no badges
      global.EggDrawerShell.ensureDrawer();
      ensurePageCardsShortcut(
        global.EggMountRegistry.query(variant, screen, "daySheet.shortcutStrip") ||
          document.querySelector("[data-egg-mount='shortcut-strip']")
      );
      STATE.flaggedCount = 0;
      updateCardsShortcutEnabled();
      telem({ event: "day_sheet_sidecar_down", variant, screen });
      return { mounted: 0, error: "sidecar_down", rows: rows.length };
    }

    STATE.flagsByAppt.clear();
    flags.forEach((f) => STATE.flagsByAppt.set(String(f.appointment_id), f));
    STATE.flaggedCount = flags.filter((f) => f.severity && f.severity !== "ok").length;

    let mounted = 0;
    rows.forEach((row) => {
      const id = row.getAttribute("data-egg-appointment-id");
      const flag = STATE.flagsByAppt.get(id);
      if (flag) {
        mountBadge(row, flag, confirmHost);
        mounted += 1;
      }
    });

    global.EggDrawerShell.ensureDrawer();
    global.EggDrawerShell.addShortcut({
      id: "hcv.flagged",
      label: "Cards",
      testId: "egg-shortcut-cards",
      onClick: onCardsToggle,
    });
    global.EggDrawerShell.addShortcut({
      id: "billing.suggestions",
      label: "Codes",
      testId: "egg-shortcut-codes",
      onClick: () => {
        if (global.EggF1Panel) {
          global.EggF1Panel.showF1Panel();
          return;
        }
        global.EggDrawerShell.setOpen(true);
        global.EggDrawerShell.setBody("Open an encounter fixture for F1 code suggestions.");
      },
    });
    global.EggDrawerShell.addShortcut({
      id: "billing.stale",
      label: "Stale",
      testId: "egg-shortcut-stale",
      onClick: () => {
        if (global.EggF3Panel) {
          global.EggF3Panel.showF3Panel();
          return;
        }
        global.EggDrawerShell.setOpen(true);
        global.EggDrawerShell.setBody("Open a billing fixture for F3 stale chips.");
      },
    });

    ensurePageCardsShortcut(
      global.EggMountRegistry.query(variant, screen, "daySheet.shortcutStrip") ||
        document.querySelector("[data-egg-mount='shortcut-strip']")
    );

    telem({
      event: "day_sheet_mounted",
      variant,
      screen,
      mount: "daySheet.appointmentBadge",
    });

    return { mounted, flagged: STATE.flaggedCount };
  }

  global.EggDaySheetMounts = { mountDaySheet, STATE };
})(typeof window !== "undefined" ? window : globalThis);
