/**
 * MountRegistry — logical mount → selectors per variant + screen.
 * Coats register logical names; shell resolves. No guessed mounts on unknown hosts.
 * @global
 */
(function (global) {
  "use strict";

  /** @type {Record<string, Record<string, Record<string, string>>>} */
  const TABLES = {
    synthetic_pro: {
      day_sheet: {
        "daySheet.root": "#egg-fixture-day-sheet",
        "daySheet.appointmentRow": "[data-egg-appointment-id]",
        "daySheet.appointmentBadge": "[data-egg-mount='appointment-badge']",
        "daySheet.shortcutStrip": "[data-egg-mount='shortcut-strip']",
        "daySheet.confirmHost": "[data-egg-mount='confirm-host']",
      },
      encounter: {
        "encounter.drawer": "[data-egg-mount='drawer-anchor']",
        "encounter.root": "#egg-fixture-encounter",
        "encounter.note": "[data-testid='egg-note-body'], [data-egg-field='subjective']",
        "encounter.shortcutStrip": "[data-egg-mount='shortcut-strip']",
      },
      billing: {
        "billing.root": "#egg-fixture-billing",
        "billing.invoiceRow": "[data-egg-claim-id]",
        "billing.invoiceChip": "[data-egg-mount='invoice-chip']",
        "billing.shortcutStrip": "[data-egg-mount='shortcut-strip']",
      },
    },
    // Pro selectors locked later (pilot DOM). Stubs mirror synthetic attrs for now.
    oscar_pro: {
      day_sheet: {
        "daySheet.root": "#egg-fixture-day-sheet, form[name='daySheetForm'], #daySheetTable",
        "daySheet.appointmentRow": "[data-egg-appointment-id]",
        "daySheet.appointmentBadge": "[data-egg-mount='appointment-badge']",
        "daySheet.shortcutStrip": "[data-egg-mount='shortcut-strip']",
        "daySheet.confirmHost": "[data-egg-mount='confirm-host']",
      },
      billing: {
        "billing.root": "#egg-fixture-billing",
        "billing.invoiceRow": "[data-egg-claim-id]",
        "billing.invoiceChip": "[data-egg-mount='invoice-chip']",
        "billing.shortcutStrip": "[data-egg-mount='shortcut-strip']",
      },
    },
  };

  function resolve(variant, screen, logicalName) {
    const byScreen = TABLES[variant] && TABLES[variant][screen];
    if (!byScreen || !byScreen[logicalName]) {
      return null;
    }
    return byScreen[logicalName];
  }

  function query(variant, screen, logicalName, root) {
    const sel = resolve(variant, screen, logicalName);
    if (!sel) return null;
    const scope = root || document;
    return scope.querySelector(sel);
  }

  function queryAll(variant, screen, logicalName, root) {
    const sel = resolve(variant, screen, logicalName);
    if (!sel) return [];
    const scope = root || document;
    return Array.from(scope.querySelectorAll(sel));
  }

  function listLogical(variant, screen) {
    const byScreen = TABLES[variant] && TABLES[variant][screen];
    return byScreen ? Object.keys(byScreen) : [];
  }

  global.EggMountRegistry = { resolve, query, queryAll, listLogical, TABLES };
})(typeof window !== "undefined" ? window : globalThis);
