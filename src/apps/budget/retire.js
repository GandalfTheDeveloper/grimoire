// Retirement (round B4): the FIRE calculator's math. Pure functions, no screen code, no personal numbers.
//
// Everything is worked out in TODAY'S DOLLARS: each return is turned into a real return with
// (1 + nominal) / (1 + inflation) − 1 (exact, rather than "nominal − inflation", which overstates growth by
// about 0.2 points at 7% and 3%). nominalAt() turns a today's-dollars amount back into the dollars of a later
// year, so the screen can say "$X at 55 = $Y today".
//
// One step per year of age:
//   before retirement  the balance grows for the year, then that year's contributions go in (end of year)
//   from retirement on that year's spending comes out at the start of the year, then the rest grows
// The money has to last through the year before life expectancy: retire at 55, life expectancy 90 = 35 years
// of spending (ages 55 to 89).
//
// Accounts by tax treatment (spec 3.6):
//   cash     untaxed here (interest tax ignored), grows at the cash return
//   taxable  brokerage: only the gains part of a withdrawal is taxed, at the capital-gains rate. Cost basis is
//            tracked; it is a fixed number of dollars, so in today's dollars it shrinks with inflation
//   trad     traditional 401(k) / IRA: every dollar out is taxed at the effective rate you set
//   roth     untaxed
//   hsa      untaxed (assumes it pays medical bills)
// Withdrawal order: cash, taxable, traditional, Roth, HSA. Traditional, Roth and HSA are treated as locked
// before 59½ (ages up to 59); years that have to draw on them are the early-access gap (they would need a
// bridge: Roth contributions, the rule of 55, 72(t) payments or a conversion ladder).
// Not modelled (v1): required minimum distributions, tax on Social Security, state tax, contribution limits.

export const TAXES = {
  trad: "Traditional 401(k) / IRA (taxed when you take it out)",
  roth: "Roth 401(k) / IRA (tax-free)",
  taxable: "Brokerage (only gains taxed)",
  hsa: "HSA (tax-free for medical)",
  cash: "Cash / savings",
};
export const TAX_SHORT = { trad: "Traditional", roth: "Roth", taxable: "Brokerage", hsa: "HSA", cash: "Cash" };
const ORDER = ["cash", "taxable", "trad", "roth", "hsa"];
const LOCKED = new Set(["trad", "roth", "hsa"]);
export const UNLOCK_AGE = 60; // 59½, in whole years of age

// Generic starting assumptions (not anyone's numbers). Percents are fractions.
export const DEFAULTS = {
  ageNow: null, retireAge: null, lifeAge: 90,
  salary: null, raise: 0.03, inflation: 0.03,
  retPre: 0.07, retPost: 0.05, cashRet: 0.04, spread: 0.02,
  spend: null, ssAmount: 0, ssAge: 67,
  tradTax: 0.12, cgTax: 0.15,
  extraTo: "", accounts: [],
};

export const realRate = (nominal, inflation) => (1 + (Number(nominal) || 0)) / (1 + (Number(inflation) || 0)) - 1;
const num = (x) => typeof x === "number" && Number.isFinite(x);

// Fill in defaults; never trusts a stored record's shape.
export function normalize(sc) {
  const s = { ...DEFAULTS, ...(sc || {}) };
  for (const k of Object.keys(DEFAULTS)) if (k !== "accounts" && k !== "extraTo" && !num(s[k]) && s[k] !== null) s[k] = DEFAULTS[k];
  s.accounts = Array.isArray(s.accounts) ? s.accounts.filter((a) => a && typeof a === "object").map((a) => ({
    id: String(a.id || ""), name: String(a.name || ""), tax: TAXES[a.tax] ? a.tax : "trad",
    start: num(a.start) ? a.start : 0, fromAccountId: String(a.fromAccountId || ""), basisPct: num(a.basisPct) ? a.basisPct : 1,
    contribMode: a.contribMode === "pct" ? "pct" : "amount", contrib: num(a.contrib) ? a.contrib : 0, match: num(a.match) ? a.match : 0,
  })) : [];
  return s;
}

// What is missing or contradictory, in words. An empty list = ready to calculate.
export function problems(s) {
  const out = [];
  if (!num(s.ageNow)) out.push("your age now");
  if (!num(s.retireAge)) out.push("the age you want to retire");
  if (!num(s.lifeAge)) out.push("life expectancy");
  if (!num(s.spend)) out.push("spending a year in retirement");
  if (out.length) return out;
  if (s.retireAge < s.ageNow) out.push("retirement age is below your age now");
  if (s.lifeAge <= s.retireAge) out.push("life expectancy must be above the retirement age");
  if (s.lifeAge - s.ageNow > 100) out.push("more than 100 years to plan is past what this works out");
  if (s.inflation <= -1) out.push("inflation can't be −100% or lower");
  return out;
}

export const nominalAt = (s, age, amount) => amount * (1 + s.inflation) ** (age - s.ageNow);
export const yearAt = (s, age, thisYear = new Date().getFullYear()) => thisYear + (age - s.ageNow);
const salaryAt = (s, y) => (num(s.salary) ? s.salary : 0) * (1 + realRate(s.raise, s.inflation)) ** y;

// Contributions per account for year y (0 = this year), today's dollars. user = yours, match = employer's.
export function contribAt(s, a, y) {
  const sal = salaryAt(s, y);
  const user = a.contribMode === "pct" ? a.contrib * sal : a.contrib;
  return { user, match: (a.match || 0) * sal };
}
export function contribNow(s) {
  let user = 0, match = 0;
  for (const a of s.accounts) { const c = contribAt(s, a, 0); user += c.user; match += c.match; }
  return { user, match };
}

// The year-by-year run. opts: retireAge (override), bump (added to both nominal returns: the bands),
// extra (today's dollars a year added to extraTo's contributions), debt (a shortfall is borrowed and keeps
// compounding instead of stopping, so the solver sees a smooth number).
export function simulate(s, { retireAge = s.retireAge, bump = 0, extra = 0, debt = false } = {}) {
  const rPre = realRate(s.retPre + bump, s.inflation), rPost = realRate(s.retPost + bump, s.inflation), rCash = realRate(s.cashRet, s.inflation);
  const list = s.accounts.length ? s.accounts : [{ id: "_", name: "Savings", tax: "roth", start: 0, basisPct: 1, contribMode: "amount", contrib: 0, match: 0 }];
  const acc = list.map((a) => ({ a, bal: a.start || 0, basis: (a.start || 0) * (a.basisPct ?? 1) }));
  const extraIdx = Math.max(0, acc.findIndex((x) => x.a.id === s.extraTo));
  const total = () => acc.reduce((t, x) => t + x.bal, 0);
  let owed = 0;
  const rows = [];
  const gap = [];
  let runsOut = null, atRetire = null, byAcct = null;
  const grow = (rate) => {
    for (const x of acc) {
      x.bal *= 1 + (x.a.tax === "cash" ? rCash : rate);
      if (x.a.tax === "taxable") x.basis /= 1 + s.inflation;
    }
    owed *= 1 + rate;
  };
  for (let age = s.ageNow; age < s.lifeAge; age++) {
    const y = age - s.ageNow;
    const row = { age, start: total() - owed, contrib: 0, match: 0, need: 0, ss: 0, out: 0, tax: 0, short: 0, locked: 0 };
    if (age === retireAge) { atRetire = row.start; byAcct = acc.map((x) => ({ id: x.a.id, name: x.a.name, tax: x.a.tax, bal: x.bal })); }
    if (age < retireAge) {
      grow(rPre);
      acc.forEach((x, i) => {
        const c = contribAt(s, x.a, y);
        const add = c.user + c.match + (i === extraIdx ? extra : 0);
        x.bal += add;
        if (x.a.tax === "taxable") x.basis += add;
        row.contrib += c.user + (i === extraIdx ? extra : 0);
        row.match += c.match;
      });
    } else {
      row.ss = age >= s.ssAge ? s.ssAmount || 0 : 0;
      row.need = Math.max(0, s.spend - row.ss);
      let left = row.need;
      for (const tax of ORDER) {
        for (const x of acc) {
          if (x.a.tax !== tax || left <= 1e-9 || x.bal <= 1e-9) continue;
          const gains = tax === "taxable" ? Math.max(0, 1 - x.basis / x.bal) : 0;
          const keep = tax === "trad" ? 1 - s.tradTax : tax === "taxable" ? 1 - s.cgTax * gains : 1;
          if (keep <= 0) continue;
          const gross = Math.min(x.bal, left / keep);
          if (tax === "taxable") x.basis -= gross * (x.basis / x.bal);
          x.bal -= gross;
          const net = gross * keep;
          left -= net;
          row.out += gross;
          row.tax += gross - net;
          if (LOCKED.has(tax) && age < UNLOCK_AGE) row.locked += net;
        }
      }
      if (left > 1e-6) {
        if (debt) owed += left; else { row.short = left; if (runsOut === null) runsOut = age; }
      }
      if (row.locked > 0.005) gap.push({ age, amount: row.locked });
      grow(rPost);
    }
    rows.push(row);
  }
  const end = total() - owed;
  rows.push({ age: s.lifeAge, start: end, contrib: 0, match: 0, need: 0, ss: 0, out: 0, tax: 0, short: 0, locked: 0, last: true });
  if (atRetire === null) { atRetire = end; byAcct = acc.map((x) => ({ id: x.a.id, name: x.a.name, tax: x.a.tax, bal: x.bal })); }
  return { rows, atRetire, byAcct, end, runsOut, gap, lasts: runsOut === null };
}

// Mode (a): project with what you put in now, plus the conservative / optimistic bands.
export function project(s) {
  return { mid: simulate(s), low: simulate(s, { bump: -s.spread }), high: simulate(s, { bump: s.spread }) };
}

// Mode (b): "retire at A living like $S a year today". Finds the extra a year (today's dollars, into extraTo)
// that leaves exactly nothing at life expectancy. Negative = you could put in less. Floor: you can't put in less
// than nothing, so the extra never goes below minus what you put into that account now.
export function solveTarget(s, opts = {}) {
  const f = (x) => simulate(s, { ...opts, extra: x, debt: true }).end;
  const list = s.accounts.length ? s.accounts : [{ id: "_", contribMode: "amount", contrib: 0, match: 0 }];
  const target = list.find((a) => a.id === s.extraTo) || list[0];
  const u = contribAt(s, target, 0).user;
  const lo0 = u > 0 ? -u : 0;
  if (s.retireAge <= s.ageNow) { // retiring now: nothing more can go in
    const r = simulate(s, opts);
    return { extra: 0, floor: true, retireNow: true, need: needAt(s, opts), have: r.atRetire, targetId: target.id };
  }
  let lo = lo0, hi = Math.max(1000, -lo0);
  if (f(lo) >= 0) return { extra: lo0, floor: true, need: needAt(s, opts), have: simulate(s, opts).atRetire, targetId: target.id };
  for (let i = 0; f(hi) < 0; i++) { hi *= 2; if (i > 40) return { extra: null, need: needAt(s, opts), have: simulate(s, opts).atRetire, targetId: target.id }; }
  for (let i = 0; i < 80 && hi - lo > 0.005; i++) { const mid = (lo + hi) / 2; if (f(mid) >= 0) hi = mid; else lo = mid; }
  const extra = hi;
  return { extra, floor: false, need: simulate(s, { ...opts, extra, debt: true }).atRetire, have: simulate(s, opts).atRetire, targetId: target.id };
}

// The nest egg needed at retirement with the accounts as they would stand (used when no solve is possible):
// the balance that leaves nothing at life expectancy, found by scaling every account at retirement.
export function needAt(s, opts = {}) {
  const base = simulate(s, opts);
  const scaled = (k) => simulate({ ...s, ageNow: s.retireAge, accounts: base.byAcct.map((b, i) => ({ ...(s.accounts[i] || { id: "_", tax: "roth", basisPct: 1, contribMode: "amount", contrib: 0, match: 0 }), start: b.bal * k })) }, { ...opts, retireAge: s.retireAge, debt: true }).end;
  if (base.atRetire <= 0) return pricePot(s); // nothing saved by then: price it as one tax-free pot
  let lo = 0, hi = 1;
  for (let i = 0; scaled(hi) < 0 && i < 60; i++) hi *= 2;
  for (let i = 0; i < 80; i++) { const m = (lo + hi) / 2; if (scaled(m) >= 0) hi = m; else lo = m; }
  return base.atRetire * hi;
}
function pricePot(s) {
  const f = (n) => simulate({ ...s, ageNow: s.retireAge, accounts: [{ id: "_", tax: "roth", start: n, basisPct: 1, contribMode: "amount", contrib: 0, match: 0 }] }, { debt: true }).end;
  let lo = 0, hi = Math.max(1000, s.spend * 10);
  for (let i = 0; f(hi) < 0 && i < 60; i++) hi *= 2;
  for (let i = 0; i < 80; i++) { const m = (lo + hi) / 2; if (f(m) >= 0) hi = m; else lo = m; }
  return hi;
}

// Mode (c): the earliest age the money lasts to life expectancy, with what you put in now. null = not before.
export function earliestAge(s, opts = {}) {
  for (let A = s.ageNow; A < s.lifeAge; A++) {
    const r = simulate({ ...s, retireAge: A }, { ...opts, retireAge: A });
    if (r.lasts) return { age: A, run: r };
  }
  return null;
}

// Hand formulas (used by the tests and shown nowhere): end-of-year deposits and start-of-year withdrawals.
export const fvAnnuity = (c, r, n) => (r === 0 ? c * n : c * ((1 + r) ** n - 1) / r);
export const pvAnnuityDue = (p, r, n) => (r === 0 ? p * n : p * (1 - (1 + r) ** -n) / r * (1 + r));
