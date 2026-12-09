/**
 * Rejection Nurse (F3) — M1 read-only audit engine.
 * Extends M0 billing-audit checks. Synthetic fixtures only.
 * Never writes OSCAR invoices, never stores MCEDT credentials.
 */

export const CLAIM_CSV_HEADER =
  "service_date,service_code,dx_code,health_card_version,amount,status,note";

export const RA_CSV_HEADER =
  "error_code,claim_ref,service_date,rejection_date,service_code,dx_code,health_card_version,amount,status,note";

/** Days for amber / red stale chips on status O only (handoff F3 / M1). */
export const STALE_AMBER_DAYS = 60;
export const STALE_RED_DAYS = 80;

/** First-submit window after service date (services on/after 1 Apr 2023). */
export const FIRST_SUBMIT_MONTHS = 3;

/** RAI window after rejection date. */
export const RAI_MONTHS = 7;

/** Routine S35 settle codes (OSCAR 19 build 3578+) — listed for awareness; auto-settle PARKED. */
export const S35_ROUTINE_CODES = Object.freeze([
  "30",
  "33",
  "35",
  "55",
  "57",
  "B2",
  "EV",
  "HM",
  "I2",
  "I6",
  "V8",
]);

/**
 * Common RA / Claims Error codes used in M0 + top §D rejections.
 * queue: moa_safe | doctor_approval | informational
 */
export const ERROR_CODE_MAP = Object.freeze({
  EH2: {
    plain:
      "Health-card version code is missing or does not match the card OHIP has on file.",
    fix: "Re-check the card version (2 letters on the card) and update the demographic / invoice.",
    queue: "moa_safe",
  },
  VH1: {
    plain: "Health number is missing or not a valid 10-digit OHIP number.",
    fix: "Ask for the health card and re-enter the 10-digit number (local Modulo-10 check first).",
    queue: "moa_safe",
  },
  VJ7: {
    plain:
      "Claim is stale-dated — first submit past the 3-month service-date window (or RAI window closed).",
    fix: "Do not use regular MCEDT Mailbox. Stale claims need MOH OPS BPS Secure; office error never excuses stale.",
    queue: "doctor_approval",
  },
  DX0: {
    plain: "Diagnostic (Dx) code is missing on the invoice.",
    fix: "Pull the Dx from the encounter note and add it to the claim (MOA-safe when the note already has it).",
    queue: "moa_safe",
  },
  REF: {
    plain: "Referring doctor is present but billing number is missing.",
    fix: "Attach the referring doctor's OHIP billing number on the invoice.",
    queue: "moa_safe",
  },
  K3X: {
    plain: "Virtual-care pair conflict: K300 (video) and K301 (phone) on the same visit.",
    fix: "Keep only one virtual modality code for the visit — doctor must choose.",
    queue: "doctor_approval",
  },
  A003F: {
    plain: "A003 general assessment may already have been billed in the last 12 months for this patient/physician.",
    fix: "Confirm frequency rule against the Schedule; change code only with doctor approval.",
    queue: "doctor_approval",
  },
  K013T: {
    plain: "K013 counselling is missing start/stop times (time-based code).",
    fix: "Add start and stop times from the note or appointment record.",
    queue: "moa_safe",
  },
});

const MS_DAY = 24 * 60 * 60 * 1000;

export function parseYmd(value) {
  if (!value || typeof value !== "string") return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
  if (!m) return null;
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  if (Number.isNaN(d.getTime())) return null;
  return d;
}

export function addMonthsUtc(date, months) {
  const d = new Date(date.getTime());
  const day = d.getUTCDate();
  d.setUTCMonth(d.getUTCMonth() + months);
  if (d.getUTCDate() < day) d.setUTCDate(0); // clamp end-of-month
  return d;
}

export function daysBetween(from, to) {
  return Math.floor((to.getTime() - from.getTime()) / MS_DAY);
}

export function formatYmd(date) {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, "0");
  const d = String(date.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function parseCsvLine(line) {
  const out = [];
  let cur = "";
  let inQ = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQ) {
      if (ch === '"' && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else if (ch === '"') {
        inQ = false;
      } else {
        cur += ch;
      }
    } else if (ch === '"') {
      inQ = true;
    } else if (ch === ",") {
      out.push(cur);
      cur = "";
    } else {
      cur += ch;
    }
  }
  out.push(cur);
  return out;
}

export function parseCsv(text) {
  const lines = String(text || "")
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (!lines.length) return { header: [], rows: [], ok: true, parse_error: null };
  const header = parseCsvLine(lines[0]).map((h) => h.trim());
  const rows = lines.slice(1).map((line) => {
    const cells = parseCsvLine(line);
    const obj = {};
    header.forEach((h, i) => {
      obj[h] = (cells[i] ?? "").trim();
    });
    return obj;
  });
  return { header, rows, ok: true, parse_error: null };
}

const CLAIM_REQUIRED = [
  "service_date",
  "service_code",
  "dx_code",
  "health_card_version",
  "amount",
  "status",
  "note",
];

const RA_REQUIRED = ["error_code", "claim_ref", "service_date", "rejection_date"];

/**
 * Fail-closed header check. Empty input is ok (no rows). Garbage / wrong shape → parse_error.
 * @param {"claims"|"ra"} kind
 */
export function validateCsvShape(kind, parsed) {
  if (!parsed.header.length && !parsed.rows.length) {
    return { ok: true, parse_error: null };
  }
  const required = kind === "ra" ? RA_REQUIRED : CLAIM_REQUIRED;
  const missing = required.filter((h) => !parsed.header.includes(h));
  if (missing.length) {
    return {
      ok: false,
      parse_error: {
        code: "CSV_HEADER",
        kind,
        message: `Garbage or wrong ${kind} CSV — missing required column(s): ${missing.join(", ")}. Refusing to audit.`,
        missing,
        header: parsed.header,
      },
    };
  }
  // Refuse rows that look like prose dump (single column, no commas in header path already covered)
  if (parsed.header.length === 1 && parsed.rows.some((r) => Object.keys(r).length <= 1)) {
    return {
      ok: false,
      parse_error: {
        code: "CSV_SHAPE",
        kind,
        message: `Garbage ${kind} CSV — expected comma-separated columns, got a single field. Refusing to audit.`,
        missing: required,
        header: parsed.header,
      },
    };
  }
  return { ok: true, parse_error: null };
}

export function normalizeClaim(row, index = 0) {
  return {
    id: row.claim_ref || row.id || `claim-${index + 1}`,
    service_date: row.service_date || "",
    service_code: (row.service_code || "").toUpperCase(),
    dx_code: row.dx_code || "",
    health_card_version: (row.health_card_version || "").toUpperCase(),
    amount: row.amount || "",
    status: (row.status || "").toUpperCase(),
    note: row.note || "",
    rejection_date: row.rejection_date || "",
    error_code: (row.error_code || "").toUpperCase(),
  };
}

function isExpiredVersion(ver) {
  if (!ver) return true;
  if (ver === "EX" || ver === "ZZ" || ver === "00") return true;
  if (!/^[A-Z]{2}$/.test(ver)) return true;
  return false;
}

function mapFromErrorCode(code) {
  const entry = ERROR_CODE_MAP[code];
  if (!entry) {
    return {
      code,
      plain: `Unrecognized error code ${code} (synthetic map — extend when pilot RA arrives).`,
      fix: "Look up the code on the Claims Error Report / Schedule notes; do not invent a fix.",
      queue: "doctor_approval",
    };
  }
  return { code, ...entry };
}

/**
 * Stale-date guard: only status O. Never flags S (settled) or other non-O.
 */
export function staleGuard(claim, asOf) {
  const status = (claim.status || "").toUpperCase();
  if (status !== "O") {
    return {
      level: "none",
      days_aged: null,
      reason: status === "S" ? "settled_skip" : "non_O_skip",
      first_submit_deadline: null,
      days_to_first_submit: null,
      rai_deadline: null,
      days_to_rai: null,
    };
  }

  const svc = parseYmd(claim.service_date);
  if (!svc) {
    return {
      level: "none",
      days_aged: null,
      reason: "bad_service_date",
      first_submit_deadline: null,
      days_to_first_submit: null,
      rai_deadline: null,
      days_to_rai: null,
    };
  }

  const daysAged = daysBetween(svc, asOf);
  let level = "none";
  if (daysAged > STALE_RED_DAYS) level = "red";
  else if (daysAged > STALE_AMBER_DAYS) level = "amber";

  const firstDeadline = addMonthsUtc(svc, FIRST_SUBMIT_MONTHS);
  const daysToFirst = daysBetween(asOf, firstDeadline);

  let raiDeadline = null;
  let daysToRai = null;
  const rej = parseYmd(claim.rejection_date);
  if (rej) {
    raiDeadline = addMonthsUtc(rej, RAI_MONTHS);
    daysToRai = daysBetween(asOf, raiDeadline);
  }

  return {
    level,
    days_aged: daysAged,
    reason: level === "none" ? "ok" : "aged_O",
    first_submit_deadline: formatYmd(firstDeadline),
    days_to_first_submit: daysToFirst,
    rai_deadline: raiDeadline ? formatYmd(raiDeadline) : null,
    days_to_rai: daysToRai,
  };
}

/** Original M0 rule checks, plus queue tags. */
export function m0Checks(claims, asOf) {
  const findings = [];
  const byVisit = new Map();

  claims.forEach((c, i) => {
    const key = `${c.service_date}|${c.note}`;
    if (!byVisit.has(key)) byVisit.set(key, []);
    byVisit.get(key).push({ ...c, _i: i });
  });

  claims.forEach((c, i) => {
    if (isExpiredVersion(c.health_card_version)) {
      const m = mapFromErrorCode("EH2");
      findings.push({
        claim_id: c.id,
        check: "expired_version",
        ...m,
        detail: `version=${c.health_card_version || "(empty)"}`,
      });
    }

    if (!c.dx_code) {
      const m = mapFromErrorCode("DX0");
      findings.push({
        claim_id: c.id,
        check: "missing_dx",
        ...m,
        detail: "dx_code empty",
      });
    }

    const hasK013Times =
      /start\s*[:=]\s*\d/i.test(c.note) && /stop\s*[:=]\s*\d/i.test(c.note);
    if (c.service_code.startsWith("K013") && !hasK013Times) {
      const m = mapFromErrorCode("K013T");
      findings.push({
        claim_id: c.id,
        check: "k013_times",
        ...m,
        detail: "K013 without start/stop times in note field",
      });
    }

    if (c.service_code.startsWith("A003") && /freq|already billed|12.?mo/i.test(c.note)) {
      const m = mapFromErrorCode("A003F");
      findings.push({
        claim_id: c.id,
        check: "a003_frequency",
        ...m,
        detail: "synthetic frequency flag in note",
      });
    }

    const stale = staleGuard(c, asOf);
    // M0 used >90; M1 uses 60/80 via staleGuard — surface as finding when amber/red
    if (stale.level === "amber" || stale.level === "red") {
      const m = mapFromErrorCode("VJ7");
      findings.push({
        claim_id: c.id,
        check: "stale_guard",
        code: "VJ7",
        plain: m.plain,
        fix: `${m.fix} Chip=${stale.level}; aged ${stale.days_aged}d; 3-mo deadline ${stale.first_submit_deadline} (${stale.days_to_first_submit}d); RAI deadline ${stale.rai_deadline ?? "n/a"}.`,
        queue: stale.level === "red" ? "doctor_approval" : "moa_safe",
        detail: JSON.stringify(stale),
        stale,
      });
    }
  });

  for (const [, group] of byVisit) {
    const codes = new Set(group.map((g) => g.service_code.slice(0, 4)));
    if (codes.has("K300") && codes.has("K301")) {
      const m = mapFromErrorCode("K3X");
      group.forEach((g) => {
        if (g.service_code.startsWith("K300") || g.service_code.startsWith("K301")) {
          findings.push({
            claim_id: g.id,
            check: "k300_k301",
            ...m,
            detail: "same visit has both K300 and K301",
          });
        }
      });
    }
  }

  return findings;
}

export function ingestRaRows(rows, asOf) {
  return rows.map((raw, i) => {
    const claim = normalizeClaim(raw, i);
    const code = claim.error_code;
    const mapped = code
      ? mapFromErrorCode(code)
      : {
          code: "",
          plain: "No error_code on RA row.",
          fix: "Add error_code from Claims Error Report.",
          queue: "moa_safe",
        };
    const stale = staleGuard(claim, asOf);
    const s35 = S35_ROUTINE_CODES.includes(code);
    return {
      claim,
      mapped,
      stale,
      s35_routine: s35,
      s35_note: s35
        ? "Routine S35 code — auto-settle PARKED until pilot; leave in informational list."
        : null,
    };
  });
}

export function splitQueues(findings) {
  const moa_safe = [];
  const doctor_approval = [];
  const informational = [];
  for (const f of findings) {
    if (f.queue === "moa_safe") moa_safe.push(f);
    else if (f.queue === "doctor_approval") doctor_approval.push(f);
    else informational.push(f);
  }
  return { moa_safe, doctor_approval, informational };
}

/**
 * Full read-only audit run.
 * @param {{ claimsText?: string, raText?: string, asOf?: string|Date }} opts
 */
function emptyAudit(asOf, parse_error) {
  return {
    as_of: formatYmd(asOf),
    ok: false,
    parse_error,
    claim_count: 0,
    ra_count: 0,
    claims: [],
    findings: [],
    queues: { moa_safe: [], doctor_approval: [], informational: [] },
    stale_chips: [],
    parked: [
      "live B→O invoice write-back",
      "MCEDT upload / credential handling",
      "real clinic RA files",
      "S35 auto-settle apply",
      "one-click apply fixes",
    ],
  };
}

export function runAudit(opts = {}) {
  const asOf =
    opts.asOf instanceof Date
      ? opts.asOf
      : parseYmd(opts.asOf) || parseYmd("2026-12-09") || new Date();

  const claimsText = opts.claimsText || "";
  const raText = opts.raText || "";
  const claimParse = parseCsv(claimsText);
  const raParse = parseCsv(raText);

  // Fail-closed: non-empty garbage must not produce fake findings
  if (claimsText.trim()) {
    const shape = validateCsvShape("claims", claimParse);
    if (!shape.ok) return emptyAudit(asOf, shape.parse_error);
  }
  if (raText.trim()) {
    const shape = validateCsvShape("ra", raParse);
    if (!shape.ok) return emptyAudit(asOf, shape.parse_error);
  }

  const claims = claimParse.rows.map((r, i) => normalizeClaim(r, i));
  const m0Findings = m0Checks(claims, asOf);
  const raIngest = ingestRaRows(raParse.rows, asOf);

  const raFindings = raIngest.map((r) => ({
    claim_id: r.claim.id,
    check: "ra_ingest",
    code: r.mapped.code,
    plain: r.mapped.plain,
    fix: r.s35_note || r.mapped.fix,
    queue: r.s35_routine ? "informational" : r.mapped.queue,
    detail: `RA ${r.mapped.code} on ${r.claim.service_date}`,
    stale: r.stale,
  }));

  const allFindings = [...m0Findings, ...raFindings];
  const queues = splitQueues(allFindings);

  const staleChips = claims.map((c) => ({
    claim_id: c.id,
    status: c.status,
    service_date: c.service_date,
    ...staleGuard(c, asOf),
  }));

  return {
    as_of: formatYmd(asOf),
    ok: true,
    parse_error: null,
    claim_count: claims.length,
    ra_count: raParse.rows.length,
    claims,
    findings: allFindings,
    queues,
    stale_chips: staleChips,
    parked: [
      "live B→O invoice write-back",
      "MCEDT upload / credential handling",
      "real clinic RA files",
      "S35 auto-settle apply",
      "one-click apply fixes",
    ],
  };
}

export const DEFAULT_SAMPLE_CLAIMS = `${CLAIM_CSV_HEADER}
2026-09-01,A003A,250,AB,85.00,O,synthetic stale red candidate
2026-10-01,A007A,250,CD,38.25,O,synthetic stale amber candidate
2026-11-20,K013A,300,EF,62.75,O,synthetic missing times
2026-11-20,A003A,250,EX,85.00,O,freq already billed 12mo synthetic
2026-11-21,K300A,250,GH,20.00,O,same visit virtual pair
2026-11-21,K301A,250,GH,15.00,O,same visit virtual pair
2026-08-15,A007A,250,IJ,38.25,S,settled old — must NOT stale-flag
2026-07-01,A003A,,KL,85.00,O,missing dx + red stale
2026-12-01,A007A,250,MN,38.25,O,fresh claim no stale
2026-10-15,A007A,250,OP,38.25,B,submitted — non-O skip stale
`;

export const DEFAULT_SAMPLE_RA = `${RA_CSV_HEADER}
EH2,SYN-EH2,2026-10-10,2026-11-15,A007A,250,EX,38.25,O,synthetic EH2 version mismatch
VH1,SYN-VH1,2026-11-01,2026-11-20,A007A,250,AB,38.25,O,synthetic VH1 bad hin note
VJ7,SYN-VJ7,2026-08-01,2026-09-10,A003A,250,CD,85.00,O,synthetic stale rejection
DX0,SYN-DX0,2026-11-05,2026-11-18,A007A,,EF,38.25,O,synthetic missing dx from RA
35,SYN-S35,2026-10-20,2026-11-01,A007A,250,GH,38.25,B,synthetic routine S35 code
REF,SYN-REF,2026-11-08,2026-11-22,A007A,250,IJ,38.25,O,synthetic missing referrer billing number
`;
