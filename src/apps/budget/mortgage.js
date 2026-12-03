// The Hoard, round B5: pure mortgage maths and market series. No React, no storage, no imports from plan.js
// (plan.js uses this file to let the Plan's mortgage line follow the loan, so this file keeps its own month
// helpers to avoid a circular import).
//
// Records (collection "data", encrypted like the rest of The Hoard):
//   loan    one record, fixed neutral id hx-loan-1 (newest edit wins if two exist):
//           { amount, rate (fraction, 0.065), termMonths, start ("YYYY-MM" of the FIRST payment),
//             extras: [{ id, month, amount, monthly }] (extra principal already paid or planned; monthly = every
//             month from that month on), accountId (Balances account it fills), lineId (Plan line),
//             followLine (the Plan line's amount = P&I + escrow), saleDate ("YYYY-MM" or ""),
//             refi: { closing, rate (a quote to check), termMonths, roll, by ("YYYY-MM" to break even by; empty =
//             the planned sale) }, whatif: { extra, apy, tax },
//             target: { mode: "auto" | "manual", rate } }
//   escrow  one VERSION of the escrow part of the payment, in force from its month on (random ids):
//           { effective: "YYYY-MM", taxes, insurance, other }  (monthly amounts)
// Market rows come from the public budget_market tab (columns Date, Mortgage30, Treasury10, FedFunds, percent).

export const LOAN_ID = "hx-loan-1";

// ---------- months ----------
const isM = (m) => typeof m === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(m);
const mIndex = (m) => Number(m.slice(0, 4)) * 12 + Number(m.slice(5, 7)) - 1;
const mFrom = (t) => `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, "0")}`;
export const addM = (m, n) => mFrom(mIndex(m) + n);
export const monthsDiff = (a, b) => mIndex(b) - mIndex(a); // b − a
const r2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
const num = (v) => (typeof v === "number" && Number.isFinite(v) ? v : null);

// ---------- payment ----------
// Standard fixed payment (principal and interest), to the cent.
export function payment(principal, annualRate, n) {
  if (!(n > 0) || !(principal > 0)) return 0;
  const r = annualRate / 12;
  if (r === 0) return r2(principal / n);
  return r2((principal * r) / (1 - (1 + r) ** -n));
}

// ---------- records ----------
export function loanRecord(records) {
  let best = null;
  for (const r of records) if (r.type === "loan" && (!best || (r.updatedAt || 0) > (best.updatedAt || 0))) best = r;
  return best;
}
export function normalizeLoan(d = {}) {
  const refi = d.refi || {}, wi = d.whatif || {}, tg = d.target || {};
  return {
    amount: num(d.amount), rate: num(d.rate), termMonths: num(d.termMonths), start: isM(d.start) ? d.start : "",
    extras: (Array.isArray(d.extras) ? d.extras : []).filter((x) => x && isM(x.month) && num(x.amount) > 0),
    accountId: d.accountId || "", lineId: d.lineId || "", followLine: !!d.followLine, saleDate: isM(d.saleDate) ? d.saleDate : "",
    refi: { closing: num(refi.closing), rate: num(refi.rate), termMonths: num(refi.termMonths) || 360, roll: !!refi.roll, by: isM(refi.by) ? refi.by : "" },
    whatif: { extra: num(wi.extra), apy: num(wi.apy), tax: num(wi.tax) ?? 0 },
    target: { mode: tg.mode === "manual" ? "manual" : "auto", rate: num(tg.rate) },
  };
}
export const loanOf = (records) => { const r = loanRecord(records); return r ? normalizeLoan(r.data) : null; };
export function loanIssues(loan) {
  const out = [];
  if (!loan) return ["the loan"];
  if (!(loan.amount > 0)) out.push("original amount");
  if (loan.rate == null || loan.rate < 0 || loan.rate > 0.3) out.push("rate");
  if (!(loan.termMonths > 0)) out.push("term");
  if (!loan.start) out.push("first payment month");
  return out;
}
export const loanReady = (loan) => loanIssues(loan).length === 0;

// Extra principal paid in `month`: one-off entries for that month plus every "monthly" entry started by then.
export function extraFor(extras, month) {
  let t = 0;
  for (const x of extras || []) if (x.monthly ? x.month <= month : x.month === month) t += x.amount;
  return r2(t);
}

// ---------- amortization ----------
// rows: one per month from the first payment until paid off: { month, interest, principal, extra, paid, balance }.
// Interest is worked out on the balance each month and rounded to the cent, as lenders do; the few cents the
// rounded payment leaves behind go into the term's last payment. Options: add (an extra $/month from addFrom on,
// for the what-if), noExtras (ignore extras).
export function schedule(loan, { add = 0, addFrom = null, noExtras = false } = {}) {
  if (!loanReady(loan)) return null;
  const pay = payment(loan.amount, loan.rate, loan.termMonths);
  const r = loan.rate / 12;
  const rows = [];
  let bal = loan.amount, totalInterest = 0, m = loan.start;
  for (let i = 0; i < 1200 && bal > 0.004; i++, m = addM(m, 1)) {
    const interest = r2(bal * r);
    // the term's last regular payment takes whatever cents the rounded payment left behind
    const principal = i === loan.termMonths - 1 ? bal : Math.min(r2(pay - interest), bal);
    if (principal <= 0) break; // a payment that does not cover the interest never pays off
    let extra = (noExtras ? 0 : extraFor(loan.extras, m)) + (addFrom && m >= addFrom ? add : 0);
    extra = Math.max(0, Math.min(r2(extra), r2(bal - principal)));
    bal = r2(bal - principal - extra);
    totalInterest += interest;
    rows.push({ month: m, interest, principal, extra, paid: r2(interest + principal + extra), balance: bal });
  }
  return { pay, rows, payoff: rows.length ? rows[rows.length - 1].month : loan.start, totalInterest: r2(totalInterest), first: loan.start };
}
export const rowAt = (sch, month) => (sch ? sch.rows[monthsDiff(sch.first, month)] || null : null);

// Balance owed at the END of `month` (after that month's payment). The month before the first payment is the
// closing month: the full amount. Earlier: null. After payoff: 0.
export function balanceAt(sch, loan, month) {
  if (!sch || !isM(month)) return null;
  const k = monthsDiff(sch.first, month);
  if (k < -1) return null;
  if (k === -1) return loan.amount;
  return k < sch.rows.length ? sch.rows[k].balance : 0;
}

// ---------- escrow (effective-dated) ----------
export function escrowVersions(records) {
  return records.filter((r) => r.type === "escrow" && isM(r.data.effective))
    .sort((a, b) => (a.data.effective < b.data.effective ? -1 : a.data.effective > b.data.effective ? 1 : (a.updatedAt || 0) - (b.updatedAt || 0)));
}
export const escrowTotal = (d) => r2((Number(d.taxes) || 0) + (Number(d.insurance) || 0) + (Number(d.other) || 0));
export function escrowAt(records, month) {
  let best = null;
  for (const v of escrowVersions(records)) if (v.data.effective <= month) best = v; // sorted: the last one wins
  return best ? { ...best.data, id: best.id, total: escrowTotal(best.data) } : null;
}

// What the loan costs in `month`: scheduled P&I (not extra principal) + escrow in force. null before the loan.
export function monthPayment(records, loan, month, sch = schedule(loan)) {
  if (!sch || month < sch.first) return null;
  const row = rowAt(sch, month);
  const esc = escrowAt(records, month);
  const pi = row ? r2(row.interest + row.principal) : 0;
  return { pi, escrow: esc ? esc.total : 0, total: r2(pi + (esc ? esc.total : 0)), row, esc };
}

// The Plan's mortgage line follows the loan (spec 3.2/3.5): amount = P&I + escrow, from the first payment on.
// Returns the amount for (lineId, month) or null when the line does not follow the loan in that month.
export function makeLineFollow(records) {
  const loan = loanOf(records);
  if (!loan || !loan.followLine || !loan.lineId || !loanReady(loan)) return null;
  const sch = schedule(loan);
  return (lineId, month) => {
    if (lineId !== loan.lineId || month < loan.start) return null;
    const p = monthPayment(records, loan, month, sch);
    return p ? p.total : null;
  };
}

// The Balances account filled from the schedule (spec 3.4: computed from amortization unless a balance is typed).
export function makeLoanDerive(records) {
  const loan = loanOf(records);
  if (!loan || !loan.accountId || !loanReady(loan)) return null;
  const sch = schedule(loan);
  return (accountId, month) => {
    if (accountId !== loan.accountId) return null;
    const b = balanceAt(sch, loan, month);
    return b == null ? null : { amount: b, since: "", source: "schedule" };
  };
}

// ---------- extra-principal what-if ----------
// Extra $/month from `from` on, against the same money in a high-yield savings account at `apy` taxed at `tax`.
// Fair comparison: both ways spend the same cash every month until the horizon (the planned sale, or the payoff
// without extra). Saving: the loan as scheduled, the extra goes to savings. Prepaying: the extra goes to the
// loan; once it is paid off, the whole payment goes to savings. Deposits at month end, monthly compounding.
export const afterTaxMonthly = (apy, tax) => (1 + (Number(apy) || 0) * (1 - (Number(tax) || 0))) ** (1 / 12) - 1;
export function whatIf(loan, from, extra, { apy = 0, tax = 0 } = {}) {
  if (!loanReady(loan) || !(extra > 0)) return null;
  const base = schedule(loan), alt = schedule(loan, { add: extra, addFrom: from });
  const start = from < loan.start ? loan.start : from;
  let horizon = loan.saleDate && loan.saleDate < base.payoff ? loan.saleDate : base.payoff;
  const mr = afterTaxMonthly(apy, tax);
  let hBase = 0, hAlt = 0;
  for (let m = start; m <= horizon; m = addM(m, 1)) {
    const cb = (rowAt(base, m) || { paid: 0 }).paid, ca = (rowAt(alt, m) || { paid: 0 }).paid;
    hBase = hBase * (1 + mr) + extra;
    hAlt = hAlt * (1 + mr) + Math.max(0, cb + extra - ca);
  }
  const wBase = hBase - balanceAt(base, loan, horizon), wAlt = hAlt - balanceAt(alt, loan, horizon);
  const eff = (1 + loan.rate / 12) ** 12 - 1; // what prepaying earns, a year, tax-free
  return {
    base, alt, horizon, sale: horizon === loan.saleDate,
    interestSaved: r2(base.totalInterest - alt.totalInterest), monthsSooner: monthsDiff(alt.payoff, base.payoff),
    savingsValue: r2(hBase), balanceSaving: balanceAt(base, loan, horizon), balancePrepay: balanceAt(alt, loan, horizon), savingsPrepay: r2(hAlt),
    advantage: r2(wAlt - wBase), // > 0: prepaying comes out ahead by this much at the horizon
    matchApy: (Number(tax) || 0) < 1 ? eff / (1 - (Number(tax) || 0)) : null, // savings rate (before tax) that ties
  };
}

// ---------- refinance ----------
// Run a balance forward `months` months at a fixed payment. Returns what was paid and what is still owed.
function runForward(principal, rate, pay, months) {
  const r = rate / 12;
  let bal = principal, paid = 0;
  for (let i = 0; i < months && bal > 0.004; i++) {
    const interest = bal * r;
    const p = Math.min(pay, bal + interest);
    paid += p;
    bal = bal + interest - p;
  }
  return { paid, bal: Math.max(0, bal) };
}

// The date a refinance has to pay for itself by: the date typed in the refinance card, else the planned sale.
export const refiBy = (loan) => (loan && (loan.refi.by || loan.saleDate)) || "";

// Refinance at the end of `month` (the balance after that month's payment) at `rate`, and compare month by month
// until `by` (the refinance card's date, else the planned sale; without either, the end of the current loan).
// "Ahead" after k months = (old payments − new payments) + (old balance − new balance) − costs paid in cash.
// The balance part matters: a fresh 30-year loan pays principal down more slowly, so part of a lower payment
// is not a saving, and when you sell you owe more. Undiscounted dollars (fine over a few years).
//   monthly          old P&I − new P&I
//   breakEvenMonths  the first month "ahead" reaches $0 (null if not by the date); breakEvenDate its month
//   net              "ahead" at the date: saved (> 0) or lost (< 0)
export function refiAt(loan, month, { closing = 0, rate, termMonths = 360, roll = false, by = "" } = {}, sch = schedule(loan)) {
  if (!sch || rate == null || !(termMonths > 0)) return null;
  const bal = balanceAt(sch, loan, month);
  if (!(bal > 0)) return null;
  const oldPay = sch.pay;
  const until = by || loan.refi.by || loan.saleDate;
  const months = until ? monthsDiff(month, until) : Math.ceil(runForward(bal, loan.rate, oldPay, 1200).paid / oldPay - 0.01);
  if (!(months > 0)) return null;
  const c = Number(closing) || 0;
  const newPrincipal = bal + (roll ? c : 0);
  const newPay = payment(newPrincipal, rate, termMonths);
  const ro = loan.rate / 12, rn = rate / 12;
  let ob = bal, nb = newPrincipal, op = 0, np = 0, beMonths = null, net = -(roll ? 0 : c) + (bal - newPrincipal);
  for (let k = 1; k <= months; k++) {
    if (ob > 0.004) { const i = ob * ro, p = Math.min(oldPay, ob + i); op += p; ob = ob + i - p; }
    if (nb > 0.004) { const i = nb * rn, p = Math.min(newPay, nb + i); np += p; nb = nb + i - p; }
    net = op + Math.max(0, ob) - (np + Math.max(0, nb) + (roll ? 0 : c));
    if (beMonths == null && net >= 0) beMonths = k;
  }
  return {
    balance: bal, months, until, oldPay, newPay, monthly: r2(oldPay - newPay), cost: c, net: r2(net),
    breakEvenMonths: beMonths, breakEvenDate: beMonths != null ? addM(month, beMonths) : "",
    oldOwed: r2(Math.max(0, ob)), newOwed: r2(Math.max(0, nb)),
  };
}

// The rate needed: the highest new rate that earns back the costs by the date (net ≥ 0). null if even 0% does
// not. With costs of $0 it sits just under the current rate (any lower rate wins), so the card asks for costs.
export function breakEvenRate(loan, month, refi, sch = schedule(loan)) {
  const f = (rate) => { const x = refiAt(loan, month, { ...refi, rate }, sch); return x ? x.net : null; };
  const at0 = f(0);
  if (at0 == null || at0 < 0) return null;
  let lo = 0, hi = loan.rate;
  if (f(hi) >= 0) return hi;
  for (let i = 0; i < 40; i++) { const mid = (lo + hi) / 2; if (f(mid) >= 0) lo = mid; else hi = mid; }
  return Math.floor(lo * 100000) / 100000;
}

// The target rate: typed (manual) or the rate needed for refinancing in that month (auto), with the refinance
// card's costs, term and date. No costs typed = no automatic target (it would just be the current rate).
export function targetRateAt(loan, month, sch = schedule(loan)) {
  if (!loanReady(loan)) return null;
  if (loan.target.mode === "manual") return loan.target.rate;
  if (month < loan.start || !(loan.refi.closing > 0)) return null;
  return breakEvenRate(loan, month, loan.refi, sch);
}

// ---------- market series ----------
const toNum = (v) => (typeof v === "number" && Number.isFinite(v) ? v : null);
// Records of the budget_market tab -> [{ date, m30, t10, ff }] sorted by date.
export function marketRows(list) {
  const byDate = new Map();
  for (const r of list || []) {
    const d = String(r.Date || "");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) continue;
    const prev = byDate.get(d);
    if (!prev || (r.updatedAt || 0) >= (prev.updatedAt || 0)) byDate.set(d, { date: d, m30: toNum(r.Mortgage30), t10: toNum(r.Treasury10), ff: toNum(r.FedFunds), updatedAt: r.updatedAt || 0 });
  }
  return [...byDate.values()].sort((a, b) => (a.date < b.date ? -1 : 1)).map(({ updatedAt, ...x }) => x);
}

// Adds spread (30-year − 10-year), its trailing 4-week average, your rate, the target and the "10-year needed"
// line (target − trailing spread). Rates are percents here (6.84), the loan's rate is a fraction.
export function marketSeries(rows, loan) {
  const ready = loanReady(loan);
  const sch = ready ? schedule(loan) : null;
  const targets = new Map(); // month -> target percent (the break-even search is the slow part, once per month)
  const targetFor = (date) => {
    if (!ready) return null;
    const m = date.slice(0, 7);
    if (!targets.has(m)) { const t = targetRateAt(loan, m, sch); targets.set(m, t == null ? null : t * 100); }
    return targets.get(m);
  };
  const out = [];
  const recent = [];
  for (const r of rows) {
    const spread = r.m30 != null && r.t10 != null ? Math.round((r.m30 - r.t10) * 1000) / 1000 : null;
    if (spread != null) { recent.push(spread); if (recent.length > 4) recent.shift(); }
    const spread4 = spread != null ? Math.round((recent.reduce((a, x) => a + x, 0) / recent.length) * 1000) / 1000 : null;
    const target = targetFor(r.date);
    out.push({ ...r, spread, spread4, mine: ready ? loan.rate * 100 : null, target, needed: target != null && spread4 != null ? Math.round((target - spread4) * 1000) / 1000 : null });
  }
  return out;
}

// ---------- chart window (ranges, pinch-zoom, pan) ----------
// Ranges: "1m".."11m" (months), "1y", "5y", "all". The window is a pair of indices [start, end] into the full
// list of weeks, so zooming out past a range keeps going into older history.
export const RANGE_KEYS = [...Array.from({ length: 11 }, (_, i) => `${i + 1}m`), "1y", "5y", "all"];
export function windowFor(rows, range) {
  const n = rows.length;
  if (!n) return [0, -1];
  const last = rows[n - 1].date;
  const months = /^(\d{1,2})m$/.test(range) ? Number(range.slice(0, -1)) : range === "1y" ? 12 : range === "5y" ? 60 : null;
  if (months == null) return [0, n - 1];
  const t = new Date(`${last}T12:00:00Z`);
  t.setUTCMonth(t.getUTCMonth() - months);
  const from = t.toISOString().slice(0, 10);
  let s = n - 1;
  while (s > 0 && rows[s - 1].date > from) s--;
  return [Math.min(s, Math.max(0, n - 2)), n - 1]; // at least two weeks
}
const MIN_SPAN = 3; // weeks: the most you can zoom in (4 points)
function clampWindow(s, span, n) {
  span = Math.max(Math.min(MIN_SPAN, n - 1), Math.min(span, n - 1));
  s = Math.max(0, Math.min(s, n - 1 - span));
  return [Math.round(s), Math.round(s + span)];
}
// factor < 1 zooms in (fewer weeks), > 1 zooms out; center = where the fingers are, 0 (left) … 1 (right)
export function zoomWindow([s, e], n, factor, center = 0.5) {
  if (n < 2) return [0, n - 1];
  const span = e - s, next = span * factor;
  const at = s + span * Math.max(0, Math.min(1, center));
  return clampWindow(at - next * center, next, n);
}
// delta in parts of the window's width: negative = back in time
export function panWindow([s, e], n, delta) {
  if (n < 2) return [0, n - 1];
  const span = e - s;
  return clampWindow(s + span * delta, span, n);
}
// A window's rows, thinned to at most `max` points (the last row of the window is always kept).
export function windowRows(rows, [s, e], max = 320) {
  const list = rows.slice(Math.max(0, s), e + 1);
  if (list.length <= max) return list;
  const step = Math.ceil(list.length / max);
  return list.filter((_, i) => i % step === 0 || i === list.length - 1);
}
// Kept for the tests and anything older: a range's rows, thinned.
export const rangeRows = (rows, range, max = 320) => windowRows(rows, windowFor(rows, range), max);

// Made-up weekly market data for demo mode (never real numbers, never the Sheet). Six years back from `now`.
export function demoMarket(now = new Date()) {
  const rows = [];
  const end = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));
  end.setUTCDate(end.getUTCDate() - ((end.getUTCDay() + 3) % 7)); // last Thursday
  const n = 52 * 6;
  for (let i = n; i >= 0; i--) {
    const d = new Date(end.getTime() - i * 7 * 86400000);
    const k = n - i;
    const m30 = 4.2 + 2.6 * (1 - Math.exp(-k / 70)) + 0.35 * Math.sin(k / 9) + 0.12 * Math.sin(k / 2.3);
    const spread = 1.7 + 0.45 * Math.sin(k / 31 + 1);
    const ff = Math.max(0.1, 0.25 + 5 * (1 - Math.exp(-k / 40)) - (k > 230 ? (k - 230) * 0.02 : 0));
    rows.push({ date: d.toISOString().slice(0, 10), m30: Math.round(m30 * 100) / 100, t10: Math.round((m30 - spread) * 1000) / 1000, ff: Math.round(ff * 1000) / 1000 });
  }
  return rows;
}

// Made-up loan for demo mode, linked to the demo Mortgage account and the demo plan's mortgage line.
export function demoLoanRecords(m0, ids = {}, t = Date.now()) {
  const start = addM(m0, -30);
  const rec = (id, type, data, k) => ({ id, type, data, createdAt: t + k, updatedAt: t + k, demo: true });
  return [
    rec("demo-loan", "loan", {
      amount: 230000, rate: 0.065, termMonths: 360, start, extras: [{ id: "demo-x1", month: addM(m0, -8), amount: 2000, monthly: false }],
      accountId: ids.accountId || "", lineId: ids.lineId || "", followLine: !!ids.lineId, saleDate: addM(m0, 54),
      refi: { closing: 6000, rate: 0.055, termMonths: 360, roll: false }, whatif: { extra: 200, apy: 0.04, tax: 0.22 }, target: { mode: "auto", rate: null },
    }, 1),
    rec("demo-escrow-1", "escrow", { effective: addM(start, -1), taxes: 260, insurance: 90, other: 0 }, 2),
    rec("demo-escrow-2", "escrow", { effective: addM(m0, -6), taxes: 280, insurance: 95, other: 0 }, 3),
  ];
}
