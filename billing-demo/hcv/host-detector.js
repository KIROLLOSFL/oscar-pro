/**
 * HostDetector — qualify OSCAR variant + screen. Fail soft; never guess mounts.
 * @global
 */
(function (global) {
  "use strict";

  const VARIANT = {
    SYNTHETIC_PRO: "synthetic_pro",
    OSCAR_PRO: "oscar_pro",
    JUNO: "juno",
    OPENOSP: "openosp",
    AVAROS: "avaros",
    SELF_HOSTED: "self_hosted",
    UNKNOWN: "unknown",
  };

  const SCREEN = {
    DAY_SHEET: "day_sheet",
    ENCOUNTER: "encounter",
    BILLING: "billing",
    UNSUPPORTED: "unsupported",
  };

  function meta(name) {
    const el = document.querySelector(`meta[name="${name}"]`);
    return el ? el.getAttribute("content") : null;
  }

  function detectVariant(href) {
    const forced = meta("egg-host-variant") || document.documentElement.getAttribute("data-egg-host");
    if (forced) return forced;

    const h = String(href || location.href).toLowerCase();
    if (h.includes("kai-oscar.com")) return VARIANT.OSCAR_PRO;
    if (h.includes("junoemr.com") || h.includes("/juno/")) return VARIANT.JUNO;
    if (h.includes("openosp.ca") || h.includes("open-o")) return VARIANT.OPENOSP;
    if (h.includes("avaros.ca")) return VARIANT.AVAROS;
    if (h.includes("/oscar/")) return VARIANT.SELF_HOSTED;
    return VARIANT.UNKNOWN;
  }

  function detectScreen() {
    const forced = meta("egg-screen") || document.documentElement.getAttribute("data-egg-screen");
    if (forced) return forced;

    if (document.querySelector("[data-egg-screen='day_sheet'], #egg-fixture-day-sheet")) {
      return SCREEN.DAY_SHEET;
    }
    if (document.querySelector("[data-egg-screen='encounter'], #egg-fixture-encounter")) {
      return SCREEN.ENCOUNTER;
    }
    if (document.querySelector("[data-egg-screen='billing'], #egg-fixture-billing")) {
      return SCREEN.BILLING;
    }
    return SCREEN.UNSUPPORTED;
  }

  function detect() {
    const variant = detectVariant();
    const screen = detectScreen();
    const supported =
      variant !== VARIANT.UNKNOWN &&
      screen !== SCREEN.UNSUPPORTED &&
      (variant === VARIANT.SYNTHETIC_PRO ||
        variant === VARIANT.OSCAR_PRO ||
        variant === VARIANT.OPENOSP ||
        variant === VARIANT.SELF_HOSTED ||
        variant === VARIANT.JUNO ||
        variant === VARIANT.AVAROS);

    return {
      variant,
      screen,
      supported: Boolean(supported && screen !== SCREEN.UNSUPPORTED),
      href: location.href,
    };
  }

  global.EggHostDetector = { detect, VARIANT, SCREEN };
})(typeof window !== "undefined" ? window : globalThis);
