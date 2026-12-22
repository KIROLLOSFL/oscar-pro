/**
 * Egg shell bootstrap — detect host, idle on unsupported, mount day-sheet badges.
 * @global
 */
(function (global) {
  "use strict";

  function showUnsupported(host) {
    // doctor-facing pages stay clean: the developer chip only shows when localStorage egg.debug = "1"; otherwise one console line
    let dbg = false; try { dbg = localStorage.getItem("egg.debug") === "1"; } catch (e) {}
    if (!dbg) { try { console.info("[egg] shell idle: unsupported page " + host.variant + "/" + host.screen); } catch (e) {} return; }
    if (document.querySelector("[data-testid='egg-unsupported-chip']")) return;
    const chip = document.createElement("div");
    chip.setAttribute("data-testid", "egg-unsupported-chip");
    chip.setAttribute("role", "status");
    chip.style.cssText =
      "position:fixed;bottom:12px;left:12px;z-index:2147483600;padding:8px 10px;background:#111;color:#fff;font:12px/1.3 ui-sans-serif,system-ui,sans-serif;border-radius:4px;";
    chip.textContent = `Egg shell idle — unsupported page (${host.variant}/${host.screen}). No mounts guessed.`;
    document.documentElement.appendChild(chip);
  }

  async function boot() {
    if (global.__EGG_SHELL_BOOTED__) return;
    global.__EGG_SHELL_BOOTED__ = true;

    const host = global.EggHostDetector.detect();
    global.__EGG_HOST__ = host;

    if (!host.supported) {
      showUnsupported(host);
      return;
    }

    global.EggDrawerShell.ensureDrawer();

    if (host.screen === "day_sheet") {
      await global.EggDaySheetMounts.mountDaySheet(host);
      if (global.EggF3Panel) global.EggF3Panel.wireStaleShortcut();
      // G1: the health-card shim is Card Molecule's v7 (content/g1-hcsearch-failsafe-v7.js), loaded in the page world
      // by its own manifest block (needs the page's jQuery); it self-mounts, so nothing to call here.
    } else if (host.screen === "encounter") {
      if (global.EggF1Panel) await global.EggF1Panel.mountEncounter(host);
      if (global.EggF3Panel) global.EggF3Panel.wireStaleShortcut();
    } else if (host.screen === "billing") {
      if (global.EggF3Panel) await global.EggF3Panel.mountBillingChips(host);
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => {
      boot();
    });
  } else {
    boot();
  }

  global.EggShell = { boot };
})(typeof window !== "undefined" ? window : globalThis);
