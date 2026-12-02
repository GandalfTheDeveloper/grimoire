// Goals: the savings tracker (spec 3.7). Planned = the Rivian tool's monthly contribution (E8) growing at
// the after-tax HYSA rate (F102) from the start month for the saving months (F82), money going in at the end
// of each month, exactly like the sheet's "HYSA balance at purchase". Actual = a chosen account's month-end
// balance minus money that was already there (baseline), or typed monthly entries.
import { addMonths, balanceAt, isMonth, monthOf, ofType } from "./plan.js";
import { fv } from "./rivian.js";
import { makeDerive } from "./actuals.js";

export const DEFAULT_START = "2027-01"; // "Months saving (Jan 2027 - Jan 2029)"

export function trackSettings(goalin) {
  const t = (goalin && goalin.track) || {};
  return {
    source: t.source === "account" ? "account" : "manual",
    accountId: t.accountId || "",
    start: isMonth(t.start) ? t.start : DEFAULT_START,
    baseline: typeof t.baseline === "number" ? t.baseline : 0,
  };
}

export const manualEntries = (records, tool = "rivian") =>
  ofType(records, "goalbal").filter((r) => r.data.tool === tool && isMonth(r.data.month) && typeof r.data.amount === "number");

// The newest typed entry for a month (two devices may each have typed one: newest edit wins).
export function manualAt(records, month) {
  let best = null;
  for (const r of manualEntries(records)) if (r.data.month === month && (!best || (r.updatedAt || 0) > (best.updatedAt || 0))) best = r;
  return best;
}

// rows: one per saving month, { month, planned, actual (null = no data), carried }
export function trackRows(records, settings, rate, monthly, months, today = monthOf()) {
  const n = Number.isFinite(months) && months > 0 ? Math.min(Math.round(months), 600) : 0;
  const derive = settings.source === "account" ? makeDerive(records) : null;
  const rows = [];
  for (let i = 0; i < n; i++) {
    const month = addMonths(settings.start, i);
    const planned = Number.isFinite(rate) && Number.isFinite(monthly) ? fv(rate / 12, i + 1, monthly) : null;
    let actual = null, carried = false;
    if (month <= today) {
      if (settings.source === "account" && settings.accountId) {
        const b = balanceAt(records, settings.accountId, month, derive);
        if (b) { actual = b.amount - settings.baseline; carried = b.carried; }
      } else if (settings.source === "manual") {
        const e = manualAt(records, month);
        if (e) actual = e.data.amount;
      }
    }
    rows.push({ month, planned, actual, carried });
  }
  return rows;
}

// The latest month with an actual: { month, actual, planned, diff, word: "ahead" | "behind" | "on plan" }
export function trackStatus(rows) {
  const last = [...rows].reverse().find((r) => r.actual !== null && r.planned !== null);
  if (!last) return null;
  const diff = last.actual - last.planned;
  const word = Math.abs(diff) < 0.5 ? "on plan" : diff > 0 ? "ahead" : "behind";
  return { month: last.month, actual: last.actual, planned: last.planned, diff, word };
}
