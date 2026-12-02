// Goals: the Rivian tool (spec 3.7). A faithful port of two spreadsheet tabs, "Rivian Math and Future
// Projections" and "What did it cost you", made live.
//
// This file is public, so it holds ONLY the sheet's structure: which numbers are inputs, and the formulas.
// Every input value arrives in records (the seed's goal record, then edits in the app, all encrypted).
// With no values, every result is "–".
//
// Keys: "M!C5" = a cell on the main tab, "W!C10" = a cell on "What did it cost you", "X!resale" = a number
// that was only written inside a sentence on the sheet (delivered by a small extra seed record).
// Formulas keep the sheet's cell names in comments so they can be checked against the spreadsheet.
import { ofType } from "./plan.js";

export const SHEET_MAIN = "Rivian Math and Future Projecti"; // as the spreadsheet stores it (31 characters)
export const SHEET_COST = "What did it cost you";
export const SHEET_EXTRA = "extra";
const PREFIX = { [SHEET_MAIN]: "M", [SHEET_COST]: "W", [SHEET_EXTRA]: "X" };

// kind: money | pct (stored as a fraction, typed as a percent) | int
const I = (key, label, kind = "money", group = "main", note = "") => ({ key, label, kind, group, note });
export const INPUTS = [
  I("M!C2", "Current (per year)", "money", "goals"),
  I("M!C3", "Take home after tax (per year)", "money", "goals"),
  I("M!C5", "Goal (per year)", "money", "goals"),
  I("M!C8", "Stretch Goal (per year)", "money", "goals"),
  I("M!C28", "Debt! · Down Payment (first price column)", "money", "rivian"),
  I("M!H28", "Debt! · Down Payment (second price column)", "money", "rivian"),
  I("M!C29", "Upfront for fees and charger install (first price column)", "money", "rivian"),
  I("M!H29", "Upfront for fees and charger install (second price column)", "money", "rivian"),
  I("M!C31", "Insurance (first price column)", "money", "rivian"),
  I("M!H31", "Insurance (second price column)", "money", "rivian"),
  I("M!C35", "Selling the miata and saving some money · Down payment (first price column)", "money", "rivian"),
  I("M!H35", "Selling the miata and saving some money · Down payment (second price column)", "money", "rivian"),
  I("M!C42", "This is a \"save up a good amount\" situation · Down payment (first price column)", "money", "rivian"),
  I("M!H42", "This is a \"save up a good amount\" situation · Down payment (second price column)", "money", "rivian"),
  I("M!F70", "Standard deduction (2026, single)", "money", "assume", "IRS 2026 inflation adjustments (OBBBA)"),
  I("M!F71", "Top of 10% bracket", "money", "assume", "2026 single filer brackets"),
  I("M!F72", "Top of 12% bracket", "money", "assume"),
  I("M!F73", "Top of 22% bracket", "money", "assume"),
  I("M!F74", "Top of 24% bracket", "money", "assume", "Neither salary reaches the 32% bracket"),
  I("M!F75", "Social Security rate", "pct", "assume"),
  I("M!F76", "Social Security wage base (2026)", "money", "assume", "SSA 2026 wage base"),
  I("M!F77", "Medicare rate", "pct", "assume", "Texas has no state income tax"),
  I("M!F78", "Inflation on spending / year", "pct", "assume", "Applied to current spending from 2026 forward"),
  I("M!F79", "Annual raise", "pct", "assume", "Set to 0% (no raises assumed). Bump this up to see raises offset inflation"),
  I("M!F80", "HYSA APY", "pct", "assume", "Estimate; check your bank's current rate"),
  I("M!F81", "Tax rate on HYSA interest", "pct", "assume", "Interest is taxed as ordinary income (22% bracket)"),
  I("M!F82", "Months saving (Jan 2027 - Jan 2029)", "int", "assume"),
  I("M!F83", "Auto loan APR", "pct", "assume", "Same {F83} your original payments implied"),
  I("M!F84", "Loan term (months)", "int", "assume"),
  I("M!F85", "Miata sale value", "money", "assume", "Implied by your original {X!origHigh} - {X!origLow}"),
  I("M!F86", "Rivian price - scenario 1", "money", "assume", "R3X price not announced yet"),
  I("M!F87", "Rivian price - scenario 2", "money", "assume"),
  I("M!F88", "401K % at {C5k}", "pct", "assume", "Gets employer match"),
  I("M!F89", "401K $ / year at {C8k}", "money", "assume", "Your choice: {F89k}/yr (about {F89pct}), not a full 10%"),
  I("W!C10", "Registration renewals", "money", "cost"),
  I("W!C11", "Tires (2 sets)", "money", "cost"),
  I("W!C12", "Home charging", "money", "cost"),
  I("W!C13", "Maintenance", "money", "cost"),
  I("W!B19", "Yearly return (first row)", "pct", "cost"),
  I("W!B20", "Yearly return (second row, also used for \"if invested at\")", "pct", "cost"),
  I("W!B21", "Yearly return (third row)", "pct", "cost"),
  I("W!B31", "Years left untouched after 2033 (row 1)", "int", "cost"),
  I("W!B32", "Years left untouched after 2033 (row 2)", "int", "cost"),
  I("W!B33", "Years left untouched after 2033 (row 3)", "int", "cost"),
  I("W!B34", "Years left untouched after 2033 (row 4)", "int", "cost"),
  I("X!extrasLow", "Likely extras, low end", "money", "cost"),
  I("X!extrasHigh", "Likely extras, high end", "money", "cost"),
  I("X!resale", "Sell the car for", "money", "cost"),
  I("X!resaleYears", "Sell the car after (years)", "int", "cost"),
  I("X!age2026", "Your age in 2026 (for the \"Age 65\" row)", "int", "cost"),
  I("X!origHigh", "Assumptions note: your original price", "money", "assume"),
  I("X!origLow", "Assumptions note: your original price after the Miata", "money", "assume"),
];
export const INPUT_BY_KEY = Object.fromEntries(INPUTS.map((x) => [x.key, x]));
// Labels that named a goal salary on the sheet carry it live: {C5k} = Goal, {C8k} = Stretch Goal ($100k style).
export const fillLabel = (label, v) => String(label).replace("{C5k}", K(v["M!C5"])).replace("{C8k}", K(v["M!C8"]));

// The typed numbers on "What did it cost you" that are now formulas (spec 5.5): key -> how to read the live one.
export const CHECKS = [
  ["W!C5", "Rivian savings (2027–28)", (r) => r.cost.save],
  ["W!C6", "Miata sale, put into the down payment", (r) => r.cost.miata],
  ["W!C7", "Upfront (sales tax, fees, charger)", (r) => r.cost.upfront],
  ["W!C8", "Loan payments", (r) => r.cost.loan],
  ["W!C9", "Insurance", (r) => r.cost.ins],
  ["W!C14", "All-in", (r) => r.cost.allIn],
  ["W!C19", "You'd have (first row)", (r) => r.cost.invest[0].have],
  ["W!C20", "You'd have (second row)", (r) => r.cost.invest[1].have],
  ["W!C21", "You'd have (third row)", (r) => r.cost.invest[2].have],
  ["W!D19", "Growth you give up (first row)", (r) => r.cost.invest[0].growth],
  ["W!D20", "Growth you give up (second row)", (r) => r.cost.invest[1].growth],
  ["W!D21", "Growth you give up (third row)", (r) => r.cost.invest[2].growth],
];

// ---------- values from records ----------
// All goal records for the Rivian tool, merged by cell (later records win), then the app's edits on top.
export function goalCells(records) {
  const out = {};
  const recs = ofType(records, "goal").filter((r) => r.data && r.data.tool === "rivian" && r.data.cells && typeof r.data.cells === "object")
    .sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
  for (const r of recs) {
    for (const [k, c] of Object.entries(r.data.cells)) {
      const [sheet, cell] = k.split("!");
      const p = PREFIX[sheet];
      if (!p || !cell || !c || typeof c.value !== "number") continue;
      out[`${p}!${cell}`] = c;
    }
  }
  return out;
}
export const GOALIN_ID = "hx-goals-1"; // the id a new settings record gets (neutral: ids are readable in the Sheet)
const goalInRec = (records) => records.filter((x) => x.type === "goalin" && x.data && x.data.tool === "rivian")
  .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0))[0] || null;
export const goalInId = (records) => { const r = goalInRec(records); return r ? r.id : GOALIN_ID; };
export const goalIn = (records) => { const r = goalInRec(records); return r ? r.data : { tool: "rivian", values: {}, linkIncome: false, track: {} }; };
// The value of every input: edited value, else the sheet's value, else null. linked: { "M!C2": n, "M!C3": n }.
export function inputValues(records, linked = null) {
  const cells = goalCells(records);
  const edits = goalIn(records).values || {};
  const v = {};
  for (const x of INPUTS) {
    if (typeof edits[x.key] === "number") v[x.key] = edits[x.key];
    else if (cells[x.key]) v[x.key] = cells[x.key].value;
    else v[x.key] = null;
  }
  if (linked) for (const [k, n] of Object.entries(linked)) if (typeof n === "number") v[k] = n;
  return v;
}

// ---------- spreadsheet functions ----------
const n = (x) => (x === null || x === undefined ? NaN : Number(x));
// PMT(rate, nper, -(principal)) as the sheet uses it: the positive monthly payment.
export function pmt(rate, nper, principal) {
  if (!(nper > 0)) return NaN;
  if (rate === 0) return principal / nper;
  return (principal * rate) / (1 - (1 + rate) ** -nper);
}
// FV(rate, nper, -payment): balance after nper end-of-period payments.
export function fv(rate, nper, payment) {
  if (rate === 0) return payment * nper;
  return payment * (((1 + rate) ** nper - 1) / rate);
}
// Federal tax on taxable income, the sheet's bracket formula (F95).
function fedTax(t, v) {
  const [b10, b12, b22, b24] = [v["M!F71"], v["M!F72"], v["M!F73"], v["M!F74"]];
  return Math.min(t, b10) * 0.1 + Math.max(0, Math.min(t, b12) - b10) * 0.12 + Math.max(0, Math.min(t, b22) - b12) * 0.22
    + Math.max(0, Math.min(t, b24) - b22) * 0.24 + Math.max(0, t - b24) * 0.32;
}
const fica = (gross, v) => Math.min(gross, v["M!F76"]) * v["M!F75"] + gross * v["M!F77"];
function taxCalc(gross, k401, v) {
  const taxable = Math.max(0, gross - k401 - v["M!F70"]);
  const fed = fedTax(taxable, v), fi = fica(gross, v);
  return { gross, k401, taxable, fed, fica: fi, total: fed + fi, takeHome: gross - (fed + fi) };
}

// ---------- the whole tool ----------
export function computeRivian(input) {
  const v = Object.fromEntries(Object.entries(input).map(([k, x]) => [k, n(x)]));
  const g = (k) => v[k];
  const C3 = g("M!C3"), C5 = g("M!C5"), C8 = g("M!C8");
  const apr = g("M!F83") / 12, term = g("M!F84");
  const price = [g("M!F86"), g("M!F87")];

  // tax calc (rows 91-98): Goal uses a 401K % (F88), Stretch Goal a fixed $ (F89)
  const t120 = taxCalc(C5, C5 * g("M!F88"), v); // F92..F98
  const t130 = taxCalc(C8, g("M!F89"), v); // H92..H98

  // Future Projections / Goals (rows 2-10)
  const goals = {
    C2: g("M!C2"), C3, E3: C3 / 12, C4: C3 / 12,
    C5, C6: t120.takeHome, E6: t120.takeHome - C3, C7: t120.takeHome / 12, E7: (t120.takeHome - C3) / 12,
    C8, E8: (t120.takeHome - C3) / 24, // E8 = E7/2
    C9: t130.takeHome, E9: (t120.takeHome - C3) / 2, C10: t130.takeHome / 12, E10: (t120.takeHome - C3) / 24,
  };
  const monthly = goals.E8;

  // Rivian savings in a HYSA (rows 100-106). Both columns save the same E8.
  const hysaRate = g("M!F80") * (1 - g("M!F81")); // F102
  const hysaBal = fv(hysaRate / 12, g("M!F82"), monthly); // F103
  const hysa = { monthly, rate: hysaRate, balance: hysaBal, interest: hysaBal - monthly * g("M!F82") };

  // Rivian scenarios (rows 27-62), [first price column (C), second price column (H)]
  const block = (downs, upfront, col) => {
    const ins = col === 0 ? g("M!C31") : g("M!H31");
    return downs.map((down) => {
      const loan = pmt(apr, term, price[col] - down);
      const perMonth = loan + ins;
      return { down, upfront, loan, ins, perMonth, perYear: perMonth * 12, interest: loan * term - (price[col] - down) };
    });
  };
  const cols = [0, 1].map((col) => {
    const P = col === 0 ? "C" : "H";
    const upfront = g(`M!${P}29`);
    const d4 = hysaBal; // C49 = F106, H49 = H106
    const downs = [g(`M!${P}28`), g(`M!${P}35`), g(`M!${P}42`), d4, d4 + g("M!F85")];
    const rows = block(downs, upfront, col);
    return rows;
  });
  const s55 = cols[0], s65 = cols[1];
  // shorthands the sentences use
  const C53 = s55[3].perMonth, C54 = s55[3].perYear, C60 = s55[4].perMonth, C61 = s55[4].perYear;

  // Year by year (rows 108-124)
  const yearRow = (label, salary, k401, spendExp, car) => {
    const t = taxCalc(salary, k401, v);
    const spending = C3 * (1 + g("M!F78")) ** spendExp;
    const left = salary - k401 - t.total - spending - car;
    return { label, salary, k401, tax: t.total, spending, car, leftYear: left, leftMonth: left / 12 };
  };
  const raise = (base, e) => base * (1 + g("M!F79")) ** e;
  const yby = (base, k401fn, carEarly) => [
    yearRow("2027", raise(base, 0), k401fn(raise(base, 0)), 1, carEarly),
    yearRow("2028", raise(base, 1), k401fn(raise(base, 1)), 2, carEarly),
    yearRow("2029 - {p1}, keep Miata", raise(base, 2), k401fn(raise(base, 2)), 3, C54),
    yearRow("2029 - {p1}, sell Miata", raise(base, 2), k401fn(raise(base, 2)), 3, C61),
    yearRow("2029 - {p2}, keep Miata", raise(base, 2), k401fn(raise(base, 2)), 3, s65[3].perYear),
    yearRow("2029 - {p2}, sell Miata", raise(base, 2), k401fn(raise(base, 2)), 3, s65[4].perYear),
  ];
  const y120 = yby(C5, (s) => s * g("M!F88"), goals.E9); // H110 = $E$9
  const y130 = yby(C8, () => g("M!F89"), goals.E9); // H119 = $C$24 = C17 = E9

  // The Goal and Stretch Goal breakdowns (rows 13-18 and 20-25). The sheet typed the two salaries into C18
  // and C25 as numbers; they now use Goal and Stretch Goal (no change at the sheet's values).
  const at120 = { C14: t120.k401, C15: t120.total, C16: C3, C17: goals.E9 };
  at120.C18 = C5 - (at120.C14 + at120.C15 + at120.C16 + at120.C17);
  const at130 = { C21: t130.k401, C22: t130.total, C23: C3, C24: at120.C17 };
  at130.C25 = C8 - (at130.C21 + at130.C22 + at130.C23 + at130.C24);

  // Minimum salary (rows 126-128), solved inside the 22% bracket
  const minSal = (spend) => (spend + s55[1].perYear - 0.22 * (g("M!F70") + g("M!F72")) + g("M!F71") * 0.1 + (g("M!F72") - g("M!F71")) * 0.12)
    / (1 - g("M!F75") - g("M!F77") - 0.22);
  const F112 = y120[2].spending;
  const minimum = { today: minSal(C3), y2029: minSal(F112) };

  // Emergency fund (row 11)
  const emergency = { low: (F112 + C61) / 2, high: (F112 + C54) / 2 };

  const main = { goals, at120, at130, s55, s65, hysa, t120, t130, y120, y130, minimum, emergency, C53, C54, C60, C61, F112, price };
  return { v, main, cost: costSheet(v, main) };
}

// ---------- What did it cost you ----------
// The sheet's figures were typed; these formulas reproduce them (spec 5.5). Scenario: first price, half the
// raise saved in a HYSA, Miata sold (column C, rows 56-62).
function costSheet(v, m) {
  const s = m.s55[4];
  const term = v["M!F84"], saveMonths = v["M!F82"];
  const save = m.goals.E8 * saveMonths; // Rivian savings (2027–28): what you put in, not the interest
  const miata = v["M!F85"];
  const upfront = s.upfront;
  const loan = s.loan * term;
  const ins = s.ins * term;
  const running = ["W!C10", "W!C11", "W!C12", "W!C13"].map((k) => v[k]);
  const allIn = save + miata + upfront + loan + ins + running.reduce((a, x) => a + x, 0);

  // The same money invested on the same schedule, valued at the end of 2033 (month 84 from Jan 2027):
  // savings monthly while saving; the Miata money and the upfront cash in the purchase month; loan and
  // insurance monthly for the loan term; the four running costs spread evenly from the purchase month to the
  // end. Money goes in at the end of each month; the yearly return compounds monthly ((1 + r)^(1/12)).
  // Reproduces the sheet's typed table within 0.3%.
  const horizon = Math.max(84, saveMonths + term);
  const flows = new Array(Number.isFinite(horizon) ? horizon : 0).fill(0);
  if (flows.length) {
    for (let i = 0; i < saveMonths && i < horizon; i++) flows[i] += m.goals.E8;
    if (saveMonths < horizon) flows[saveMonths] += miata + upfront;
    for (let i = saveMonths; i < saveMonths + term && i < horizon; i++) flows[i] += s.loan + s.ins;
    const spread = horizon - saveMonths;
    const runTotal = running.reduce((a, x) => a + x, 0);
    for (let i = saveMonths; i < horizon; i++) flows[i] += runTotal / spread;
  }
  const valueAt = (r) => {
    if (!flows.length) return NaN;
    const mr = (1 + r) ** (1 / 12) - 1;
    return flows.reduce((a, x, i) => a + x * (1 + mr) ** (flows.length - 1 - i), 0);
  };
  const invest = ["W!B19", "W!B20", "W!B21"].map((k) => {
    const have = valueAt(v[k]);
    return { rate: v[k], have, growth: have - allIn };
  });

  // Years left untouched after 2033, growing at the second row's return. Today's dollars deflate at the
  // inflation assumption (F78) from 2026 to the year it is cashed out (7 + N years). Income = 4% rule.
  const base = invest[1].have, r7 = v["W!B20"], infl = v["M!F78"];
  const untouched = ["W!B31", "W!B32", "W!B33", "W!B34"].map((k) => {
    const years = v[k];
    const worth = base * (1 + r7) ** years;
    const today = worth / (1 + infl) ** (years + 7);
    return { years, worth, today, income: today * 0.04 };
  });
  const age65Years = 65 - (v["X!age2026"] + 7);
  const age65 = { years: age65Years, worth: base * (1 + r7) ** age65Years };

  return {
    save, miata, upfront, loan, ins, loanMonth: s.loan, insMonth: s.ins, interest: s.interest, down: s.down,
    running, allIn, invest, untouched, age65, term,
    perMonth7: Math.round(allIn / 1000) * 1000 / 7 / 12, // B25 (the sheet typed the rounded all-in / 7 / 12)
    driveMonth: allIn / (v["X!resaleYears"] * 12),
  };
}

// ---------- text, the way the sheet's TEXT() shows it ----------
const roundHalfUp = (x) => Math.sign(x) * Math.round(Math.abs(x));
const intFmt = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });
const cents = new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const ok = (x) => typeof x === "number" && Number.isFinite(x);
// TEXT(x, "$#,##0")
export const T = (x) => (ok(x) ? `${x < 0 ? "-" : ""}$${intFmt.format(Math.abs(roundHalfUp(x)))}` : "–");
// the cell format "$"#,##0.00
export const C = (x) => (ok(x) ? `${x < 0 ? "-" : ""}$${cents.format(Math.abs(x))}` : "–");
// percent with up to 2 decimals, trailing zeros dropped (6.5%, 3%, 2.73%)
export const P = (x) => (ok(x) ? `${Number((x * 100).toFixed(2))}%` : "–");
// $50k / 50k style, rounding to the nearest thousand
export const K = (x, dollar = true) => (ok(x) ? `${dollar ? "$" : ""}${intFmt.format(Math.round(x / 1000))}k` : "–");
// rounded to the nearest 100 or 10
export const R100 = (x) => (ok(x) ? T(Math.round(x / 100) * 100) : "–");
export const R10 = (x) => (ok(x) ? String(Math.round(x / 10) * 10) : "–"); // no comma, as typed in that sentence
export const int = (x) => (ok(x) ? intFmt.format(x) : "–");
// one of the two goal headings was typed without a comma ($100000); this matches it
export const plain = (x) => (ok(x) ? `$${Math.round(x)}` : "–");

// One input value as text, by kind.
export const showInput = (kind, x) => (kind === "pct" ? P(x) : kind === "int" ? int(x) : C(x));
