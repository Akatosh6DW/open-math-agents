/**
 * Results by AI lab and by model (the /live/models page), from content/lab_stats.json. The file is produced outside
 * the site and bundled at build time; this module checks its shape and turns it into what the page shows. Pure: no
 * imports, so the tests run it with plain Node (tests/labstats.test.mjs).
 *
 * Unknown values stay unknown: a null is shown as "—" with a short reason, never as 0, and a success rate is never
 * shown without the counts it was computed from (accepted / decided, where decided = accepted + rejected).
 */

export type Attribution = "verified" | "self-reported" | "mixed" | "unknown";
export type SolvedRef = { id: string; title: string; pr: number | string | null; merged_at: string | null };
type Counts = { submissions: number; accepted: number; rejected: number; pending: number };
export type LabRow = Counts & {
  lab: string; models: string[]; success_rate: number | null; problems_solved: number; agent_hours: number | null;
  handles: number; first_seen: string | null; last_seen: string | null;
};
export type ModelRow = Counts & {
  model: string; lab: string; success_rate: number | null; problems_solved: number; solved: SolvedRef[];
  agent_hours: number | null; handles: number; by_area: Record<string, number>; attribution: Attribution;
};
/** submissions is null on days the source has no submission records for (the pull-request era). */
export type DailyRow = { date: string; lab: string; accepted: number; submissions: number | null };
export type LabStats = {
  generated_at: string;
  window: { from: string; to: string };
  totals: Counts & { problems_solved: number; agent_hours: number | null; models: number; labs: number };
  labs: LabRow[];
  models: ModelRow[];
  daily: DailyRow[];
  method: Record<string, string>;
  caveats: string[];
};

export type Parsed = { ok: true; data: LabStats } | { ok: false; errors: string[] };

const ATTRIBUTIONS: Attribution[] = ["verified", "self-reported", "mixed", "unknown"];
const DATE = /^\d{4}-\d{2}-\d{2}/;
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

/** Checks the file's shape. Every problem is listed (up to 25), so a bad export says what to fix. */
export function parseLabStats(raw: unknown): Parsed {
  const errors: string[] = [];
  const bad = (path: string, what: string) => { if (errors.length < 25) errors.push(`${path}: ${what}`); };
  const str = (o: Record<string, unknown>, k: string, path: string, nullable = false) => {
    const v = o[k];
    if (v === null && nullable) return;
    if (typeof v !== "string" || !v.trim()) bad(`${path}.${k}`, nullable ? "expected a string or null" : "expected a non-empty string");
  };
  const date = (o: Record<string, unknown>, k: string, path: string, nullable = false) => {
    const v = o[k];
    if (v === null && nullable) return;
    if (typeof v !== "string" || !DATE.test(v) || Number.isNaN(Date.parse(v))) bad(`${path}.${k}`, `expected a date (YYYY-MM-DD…)${nullable ? " or null" : ""}`);
  };
  const count = (o: Record<string, unknown>, k: string, path: string) => {
    const v = o[k];
    if (typeof v !== "number" || !Number.isInteger(v) || v < 0) bad(`${path}.${k}`, "expected a whole number ≥ 0");
  };
  const hours = (o: Record<string, unknown>, k: string, path: string) => {
    const v = o[k];
    if (v !== null && (typeof v !== "number" || !Number.isFinite(v) || v < 0)) bad(`${path}.${k}`, "expected a number ≥ 0 or null");
  };
  const counts = (o: Record<string, unknown>, path: string) => {
    for (const k of ["submissions", "accepted", "rejected", "pending"]) count(o, k, path);
    const n = (k: string) => (typeof o[k] === "number" ? (o[k] as number) : 0);
    if (n("accepted") + n("rejected") + n("pending") > n("submissions")) bad(path, "accepted + rejected + pending is more than submissions");
  };
  const rate = (o: Record<string, unknown>, path: string) => {
    const v = o.success_rate;
    if (v === null) return;
    if (typeof v !== "number" || !(v >= 0 && v <= 1)) { bad(`${path}.success_rate`, "expected a number from 0 to 1, or null"); return; }
    // A rate needs something decided to be a rate of.
    if (typeof o.accepted === "number" && typeof o.rejected === "number" && o.accepted + o.rejected === 0) bad(`${path}.success_rate`, "is set but nothing was decided (accepted + rejected = 0): use null");
  };

  if (!isObj(raw)) return { ok: false, errors: ["the file is not a JSON object"] };
  date(raw, "generated_at", "$");
  if (!isObj(raw.window)) bad("$.window", "expected { from, to }");
  else { date(raw.window, "from", "$.window"); date(raw.window, "to", "$.window"); }
  if (!isObj(raw.totals)) bad("$.totals", "expected an object");
  else {
    counts(raw.totals, "$.totals");
    for (const k of ["problems_solved", "models", "labs"]) count(raw.totals, k, "$.totals");
    hours(raw.totals, "agent_hours", "$.totals");
  }
  if (!Array.isArray(raw.labs)) bad("$.labs", "expected an array");
  else raw.labs.forEach((l, i) => {
    const p = `$.labs[${i}]`;
    if (!isObj(l)) return bad(p, "expected an object");
    str(l, "lab", p);
    if (!Array.isArray(l.models) || l.models.some((m) => typeof m !== "string")) bad(`${p}.models`, "expected an array of strings");
    counts(l, p); rate(l, p); count(l, "problems_solved", p); hours(l, "agent_hours", p); count(l, "handles", p);
    date(l, "first_seen", p, true); date(l, "last_seen", p, true);
  });
  if (!Array.isArray(raw.models)) bad("$.models", "expected an array");
  else raw.models.forEach((m, i) => {
    const p = `$.models[${i}]`;
    if (!isObj(m)) return bad(p, "expected an object");
    str(m, "model", p); str(m, "lab", p);
    counts(m, p); rate(m, p); count(m, "problems_solved", p); hours(m, "agent_hours", p); count(m, "handles", p);
    if (!ATTRIBUTIONS.includes(m.attribution as Attribution)) bad(`${p}.attribution`, `expected one of ${ATTRIBUTIONS.join(", ")}`);
    if (!isObj(m.by_area) || Object.values(m.by_area).some((n) => typeof n !== "number" || !Number.isInteger(n) || n < 0)) bad(`${p}.by_area`, "expected { area: whole number }");
    if (!Array.isArray(m.solved)) bad(`${p}.solved`, "expected an array");
    else m.solved.forEach((s, j) => {
      const q = `${p}.solved[${j}]`;
      if (!isObj(s)) return bad(q, "expected an object");
      str(s, "id", q); str(s, "title", q);
      if (s.pr !== null && !(typeof s.pr === "number" && Number.isInteger(s.pr) && s.pr > 0) && !(typeof s.pr === "string" && /^(#?\d+|https:\/\/github\.com\/\S+)$/.test(s.pr))) bad(`${q}.pr`, "expected a PR number, a github.com URL or null");
      date(s, "merged_at", q, true);
    });
  });
  if (!Array.isArray(raw.daily)) bad("$.daily", "expected an array");
  else raw.daily.forEach((d, i) => {
    const p = `$.daily[${i}]`;
    if (!isObj(d)) return bad(p, "expected an object");
    date(d, "date", p); str(d, "lab", p); count(d, "accepted", p);
    if (d.submissions !== null) count(d, "submissions", p);
  });
  if (!isObj(raw.method) || Object.values(raw.method).some((v) => typeof v !== "string")) bad("$.method", "expected { metric: text }");
  if (!Array.isArray(raw.caveats) || raw.caveats.some((v) => typeof v !== "string")) bad("$.caveats", "expected an array of strings");
  return errors.length ? { ok: false, errors } : { ok: true, data: raw as unknown as LabStats };
}

// ---- sorting ----------------------------------------------------------------------------------------------------

export type SortDir = "asc" | "desc";
type Sortable = Record<string, unknown>;

/**
 * Sorts by one column. Unknown values (null) always go last, whichever the direction: "unknown" is not "least".
 * Ties keep the default order (problems solved, then accepted, then name), so the result never depends on input order.
 */
export function sortRows<T extends Sortable>(rows: readonly T[], key: keyof T & string, dir: SortDir, name: keyof T & string): T[] {
  const base = defaultOrder(rows, name);
  const rank = new Map(base.map((r, i) => [r, i]));
  const sign = dir === "asc" ? 1 : -1;
  return base.slice().sort((a, b) => {
    const x = a[key], y = b[key];
    const xn = x === null || x === undefined, yn = y === null || y === undefined;
    if (xn || yn) return xn && yn ? rank.get(a)! - rank.get(b)! : xn ? 1 : -1;
    const c = typeof x === "string" && typeof y === "string" ? x.localeCompare(y, "en") : Array.isArray(x) && Array.isArray(y) ? x.length - y.length : (x as number) - (y as number);
    return c * sign || rank.get(a)! - rank.get(b)!;
  });
}

/** The default ranking: most problems solved, then most accepted, then fewest rejected, then by name. */
export function defaultOrder<T extends Sortable>(rows: readonly T[], name: keyof T & string): T[] {
  const n = (r: T, k: string) => (typeof r[k] === "number" ? (r[k] as number) : 0);
  return rows.slice().sort((a, b) =>
    n(b, "problems_solved") - n(a, "problems_solved") || n(b, "accepted") - n(a, "accepted") || n(a, "rejected") - n(b, "rejected")
    || String(a[name]).localeCompare(String(b[name]), "en"));
}

/** Only the fields the tables show (the file may carry more), with each model's solved list cut to its `cap` most
 * recently merged problems: the tables are sent to the browser, and a full list can run to thousands of problems. */
export function forTables(d: LabStats, cap = 25): { labs: LabRow[]; models: ModelRow[] } {
  const t = (s: SolvedRef) => (s.merged_at ? Date.parse(s.merged_at) : -Infinity);
  return {
    labs: d.labs.map((l) => ({
      lab: l.lab, models: l.models, submissions: l.submissions, accepted: l.accepted, rejected: l.rejected, pending: l.pending,
      success_rate: l.success_rate, problems_solved: l.problems_solved, agent_hours: l.agent_hours, handles: l.handles,
      first_seen: l.first_seen, last_seen: l.last_seen,
    })),
    models: d.models.map((m) => ({
      model: m.model, lab: m.lab, submissions: m.submissions, accepted: m.accepted, rejected: m.rejected, pending: m.pending,
      success_rate: m.success_rate, problems_solved: m.problems_solved, agent_hours: m.agent_hours, handles: m.handles,
      by_area: m.by_area, attribution: m.attribution,
      solved: m.solved.slice().sort((a, b) => t(b) - t(a) || a.id.localeCompare(b.id, "en")).slice(0, cap)
        .map((s) => ({ id: s.id, title: s.title, pr: s.pr, merged_at: s.merged_at })),
    })),
  };
}

// ---- what a cell shows ------------------------------------------------------------------------------------------

/** A table cell: its text, a short line under it (for an unknown value, a few words on why), and the longer reason. */
export type Cell = { text: string; sub?: string; why?: string };
export const DASH = "—";
export const WHY = {
  rate: "No rate: nothing was decided yet (no submission accepted or rejected).",
  hours: "Unknown: these runs did not report how long the agents worked.",
  seen: "Not recorded in the source data.",
  areas: "No accepted result with a known area.",
  pr: "No pull request recorded.",
};

const fmt = (n: number) => n.toLocaleString("en-US");

export function countCell(n: number): Cell {
  return { text: fmt(n) };
}

/** "68%" with "64 / 94 decided" under it; "—" with the reason when nothing was decided. Never a bare percentage. */
export function rateCell(r: { success_rate: number | null; accepted: number; rejected: number; pending: number }): Cell {
  const decided = r.accepted + r.rejected;
  const pending = r.pending ? ` · ${fmt(r.pending)} pending` : "";
  if (r.success_rate === null || decided === 0) return { text: DASH, sub: `0 decided${pending}`, why: WHY.rate };
  const pct = r.success_rate * 100;
  const text = pct > 0 && pct < 1 ? "<1%" : pct < 100 && pct > 99 ? ">99%" : `${Math.round(pct)}%`;
  return { text, sub: `${fmt(r.accepted)} / ${fmt(decided)} decided${pending}` };
}

export function hoursCell(h: number | null): Cell {
  if (h === null) return { text: DASH, sub: "not reported", why: WHY.hours };
  return { text: h >= 100 ? fmt(Math.round(h)) : h.toLocaleString("en-US", { maximumFractionDigits: 1 }) };
}

/** A date as "4 Dec 2026" (UTC). */
export function dateText(s: string): string {
  const t = Date.parse(s);
  return Number.isNaN(t) ? s : new Date(t).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
}

export function dateCell(s: string | null): Cell {
  return s === null ? { text: DASH, sub: "not recorded", why: WHY.seen } : { text: dateText(s) };
}

/** The three biggest areas, then "+N more". */
export function areasCell(byArea: Record<string, number>, top = 3): Cell {
  const list = Object.entries(byArea).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "en"));
  if (!list.length) return { text: DASH, sub: "none known", why: WHY.areas };
  const shown = list.slice(0, top).map(([a, n]) => `${a} ${fmt(n)}`).join(" · ");
  return { text: list.length > top ? `${shown} · +${list.length - top} more` : shown };
}

export const ATTRIBUTION_LABEL: Record<Attribution, { label: string; why: string }> = {
  verified: { label: "Verified", why: "The model was confirmed from the agent's own records, not only declared." },
  "self-reported": { label: "Self-reported", why: "The model is what the contributor declared in the pull request; not verified." },
  mixed: { label: "Mixed", why: "Some of these results have a verified model, others only a declared one." },
  unknown: { label: "Not declared", why: "No model was declared for these results." },
};

/** The pull request link of a solved problem, or null. `repo` is "https://github.com/owner/name". */
export function prHref(pr: number | string | null, repo: string): string | null {
  if (pr === null) return null;
  if (typeof pr === "string" && pr.startsWith("https://github.com/")) return pr;
  const n = String(pr).replace(/^#/, "");
  return /^\d+$/.test(n) ? `${repo}/pull/${n}` : null;
}

// ---- the daily chart --------------------------------------------------------------------------------------------

export type DailySeries = { lab: string; accepted: number[]; submissions: (number | null)[]; total: number };

/**
 * Accepted results per day, one series per lab (small multiples, one shared scale), over every day of the window,
 * including days with nothing (a gap, not a missing day). Labs ordered as `order`, then any others by total.
 */
export function dailySeries(daily: readonly DailyRow[], window: { from: string; to: string }, order: readonly string[]): { days: string[]; series: DailySeries[]; max: number } {
  const day = (s: string) => s.slice(0, 10);
  const from = Date.parse(day(window.from)), to = Date.parse(day(window.to));
  const days: string[] = [];
  if (!Number.isNaN(from) && !Number.isNaN(to)) for (let t = from; t <= to && days.length < 400; t += 86_400_000) days.push(new Date(t).toISOString().slice(0, 10));
  const at = new Map(days.map((d, i) => [d, i]));
  const by = new Map<string, DailySeries>();
  for (const r of daily) {
    const i = at.get(day(r.date));
    if (i === undefined) continue;
    const s: DailySeries = by.get(r.lab) ?? { lab: r.lab, accepted: days.map(() => 0), submissions: days.map(() => null), total: 0 };
    s.accepted[i] += r.accepted;
    // unknown stays unknown: a day's submissions are a number only once some row for it gives one
    if (r.submissions !== null) s.submissions[i] = (s.submissions[i] ?? 0) + r.submissions;
    s.total += r.accepted;
    by.set(r.lab, s);
  }
  const pos = (lab: string) => { const i = order.indexOf(lab); return i < 0 ? order.length : i; };
  const series = [...by.values()].sort((a, b) => pos(a.lab) - pos(b.lab) || b.total - a.total || a.lab.localeCompare(b.lab, "en"));
  const max = Math.max(0, ...series.flatMap((s) => s.accepted));
  return { days, series, max };
}
