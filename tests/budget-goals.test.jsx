// The Hoard, round B3: Goals (the Rivian tool and the savings tracker).
// FAKE DATA ONLY: every number here is made up (charter section 5). The tax figures are the public 2026 ones.
// The port was also checked, outside the repo, against the real spreadsheet: all 191 calculated cells on the
// main tab identical, 31 of 33 sentences identical (the other two differ by rounding, within 1%).
import { describe, it, expect, beforeAll, beforeEach, afterEach, vi } from "vitest";
import { render, screen, fireEvent, cleanup, act, configure, within, waitFor } from "@testing-library/react";
import App from "../src/shell/App.jsx";
import { sync, db, data, vault, collectionsFor } from "../src/core/index.js";
import { setSyncStatus } from "../src/core/syncStatus.js";
import { createBackend } from "./sim/sheetsSim.js";
import { fillLabel, INPUT_BY_KEY, computeRivian, inputValues, goalCells, pmt, fv, T, C, P, K, R10, R100, plain, CHECKS, INPUTS, SHEET_MAIN, SHEET_COST } from "../src/apps/budget/rivian.js";
import { sentences, approxK, approxYr } from "../src/apps/budget/rivianText.js";
import { trackRows, trackStatus, trackSettings } from "../src/apps/budget/goalTrack.js";
import { demoRecords } from "../src/apps/budget/demo.js";
import { resetStoreCache, setDemoOn } from "../src/apps/budget/store.js";

configure({ asyncUtilTimeout: 4000 });

// ---------- a made-up Rivian sheet ----------
const MAIN = { C2: 70000, C3: 56000, C5: 100000, C8: 110000, C28: 0, H28: 0, C29: 4000, H29: 4500, C31: 250, H31: 280, C35: 10000, H35: 10000, C42: 20000, H42: 20000,
  F70: 16100, F71: 12400, F72: 50400, F73: 105700, F74: 201775, F75: 0.062, F76: 184500, F77: 0.0145, F78: 0.03, F79: 0, F80: 0.04, F81: 0.22, F82: 24, F83: 0.07, F84: 60,
  F85: 9000, F86: 50000, F87: 60000, F88: 0.05, F89: 10000 };
const COST = { C10: 700, C11: 3000, C12: 2800, C13: 1200, B19: 0.05, B20: 0.07, B21: 0.1, B31: 15, B32: 20, B33: 25, B34: 30, C14: 71234 };
const EXTRA = { extrasLow: 2000, extrasHigh: 5000, resale: 22000, resaleYears: 5, age2026: 31, origHigh: 40000, origLow: 31000 };
const cellsOf = (sheet, o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [`${sheet}!${k}`, { value: v, label: "", assumption: false }]));
const GOAL = { tool: "rivian", source: "fake.xlsx", cells: { ...cellsOf(SHEET_MAIN, MAIN), ...cellsOf(SHEET_COST, COST), ...cellsOf("extra", EXTRA) } };
let n = 0;
const R = (type, d, extra = {}) => ({ id: `g${++n}xxxxxxxx`, type, data: d, createdAt: n, updatedAt: n, ...extra });
const fakeRecs = () => [R("goal", GOAL)];

describe("spreadsheet functions and text", () => {
  it("PMT and FV the way the sheet uses them", () => {
    expect(pmt(0.07 / 12, 60, 50000)).toBeCloseTo(990.06, 2); // standard amortisation table value
    expect(pmt(0, 60, 6000)).toBe(100);
    expect(fv(0, 24, 100)).toBe(2400);
    let bal = 0; for (let i = 0; i < 24; i++) bal = bal * (1 + 0.003) + 100; // end-of-month deposits
    expect(fv(0.003, 24, 100)).toBeCloseTo(bal, 8);
  });
  it("TEXT() rounding and the sheet's number styles", () => {
    expect(T(2468.78)).toBe("$2,469");
    expect(T(-12.5)).toBe("-$13"); // half away from zero, like the sheet
    expect(T(NaN)).toBe("–");
    expect(C(1076.138)).toBe("$1,076.14");
    expect(P(0.065)).toBe("6.5%");
    expect(P(0.0273)).toBe("2.73%");
    expect(K(48000, false)).toBe("48k");
    expect(K(140000)).toBe("$140k");
    expect(plain(140000)).toBe("$140000"); // that heading was typed without a comma
    expect(R10(2346.6)).toBe("2350");
    expect(R100(108149)).toBe("$108,100");
    expect(approxK(324193)).toBe("~$324k");
    expect(approxK(957070, false)).toBe("~957k");
    expect(approxYr(6768)).toBe("~$6,800/yr");
  });
});

describe("the Rivian Math tab (hand-checked with made-up numbers)", () => {
  const r = computeRivian(inputValues(fakeRecs()));
  const m = r.main;
  it("tax calc at both salaries", () => {
    // $100k: 401K 5% = 5,000; taxable 100,000 − 5,000 − 16,100 = 78,900
    // fed = 1,240 + 4,560 + (78,900 − 50,400) × 22% = 12,070; FICA 6,200 + 1,450 = 7,650
    expect(m.t120.taxable).toBe(78900);
    expect(m.t120.fed).toBeCloseTo(12070, 6);
    expect(m.t120.fica).toBeCloseTo(7650, 6);
    expect(m.t120.takeHome).toBeCloseTo(80280, 6);
    // $110k: 401K 10,000; taxable 83,900; fed 1,240 + 4,560 + 33,500 × 22% = 13,170; FICA 6,820 + 1,595
    expect(m.t130.takeHome).toBeCloseTo(110000 - 13170 - 8415, 6);
  });
  it("goals block, the two breakdowns, and the goal salaries no longer hard-coded", () => {
    expect(m.goals.E6).toBeCloseTo(24280, 6);
    expect(m.goals.E8).toBeCloseTo(24280 / 24, 6);
    expect(m.goals.E9).toBeCloseTo(12140, 6);
    expect(m.at120.C18).toBeCloseTo(100000 - (5000 + 19720 + 56000 + 12140), 6); // uses Goal, not a typed salary
    expect(m.at130.C25).toBeCloseTo(110000 - (10000 + 21585 + 56000 + 12140), 6);
  });
  it("scenarios: loan, interest, the HYSA down payment and + Miata", () => {
    expect(m.s55[0].loan).toBeCloseTo(990.06, 2);
    expect(m.s55[0].interest).toBeCloseTo(990.0599 * 60 - 50000, 0);
    const rate = 0.04 * (1 - 0.22);
    expect(m.hysa.rate).toBeCloseTo(0.0312, 10);
    expect(m.s55[3].down).toBeCloseTo(fv(rate / 12, 24, m.goals.E8), 6);
    expect(m.s55[4].down).toBeCloseTo(m.s55[3].down + 9000, 6);
    expect(m.s65[1].upfront).toBe(4500);
    expect(m.s55[2].perYear).toBeCloseTo((m.s55[2].loan + 250) * 12, 6);
  });
  it("year by year: spending inflates from 2026, 2029 rows carry the car", () => {
    expect(m.y120[0].spending).toBeCloseTo(56000 * 1.03, 6);
    expect(m.y120[2].spending).toBeCloseTo(56000 * 1.03 ** 3, 6);
    expect(m.y120[0].car).toBeCloseTo(m.goals.E9, 6);
    expect(m.y120[3].car).toBeCloseTo(m.s55[4].perYear, 6);
    expect(m.y130[5].car).toBeCloseTo(m.s65[4].perYear, 6);
    expect(m.y130[0].k401).toBe(10000);
  });
  it("sentences keep the sheet's wording with the numbers filled in", () => {
    const s = sentences(r);
    expect(s.C13).toBe("$100,000 / Year");
    expect(s.C20).toBe("$110000 / Year");
    expect(s.C27).toBe("$50,000 Rivian Jan 2029");
    expect(s.H27).toBe("60k Rivian Jan 2029");
    expect(s.I14).toBe("I would NEED $4,000 cash for fees and Charger install costs");
    expect(s.F23).toMatch(/^In this situation, I get the Rivian, AND get to contribute \$5,000 more per year into a 401K, AND have \$3,135 more leftover per year than at \$100k \(2029 after Rivian: \$[\d,]+ \/ month keeping the Miata\), which is a bit healthier$/);
    expect(s.F17).toMatch(/after financing a 50k Rivian and paying/);
    expect(s.B49).toBe("saving half of monthly increase making 100k/year starting in January");
    expect(s.B65).toMatch(/to afford the \$50,000 Rivian with a \$10,000 down payment, AND I would need \$4,000 up front cash$/);
    expect(s.H89).toBe("Your choice: $10k/yr (about 9.1%), not a full 10%");
    expect(s.H85).toBe("Implied by your original $40k - $31k");
  });
  it("labels that named a goal salary follow Goal and Stretch Goal", () => {
    expect(fillLabel(INPUT_BY_KEY["M!F88"].label, r.v)).toBe("401K % at $100k");
    expect(fillLabel(INPUT_BY_KEY["M!F89"].label, r.v)).toBe("401K $ / year at $110k");
  });
  it("a missing number shows – instead of a guess", () => {
    const v = inputValues([R("goal", { tool: "rivian", cells: cellsOf(SHEET_MAIN, { ...MAIN, C3: undefined }) })]);
    expect(v["M!C3"]).toBeNull();
    const rr = computeRivian(v);
    expect(T(rr.main.goals.E6)).toBe("–");
    expect(sentences(rr).G18).toMatch(/This is – additional/);
  });
});

describe("What did it cost you (the typed figures as formulas)", () => {
  const r = computeRivian(inputValues(fakeRecs()));
  const c = r.cost, m = r.main;
  it("items and all-in", () => {
    expect(c.save).toBeCloseTo(m.goals.E8 * 24, 6);
    expect(c.loan).toBeCloseTo(m.s55[4].loan * 60, 6);
    expect(c.ins).toBe(250 * 60);
    expect(c.allIn).toBeCloseTo(c.save + 9000 + 4000 + c.loan + c.ins + 700 + 3000 + 2800 + 1200, 6);
  });
  it("invested instead: at 0% you just get the money back; more return, more growth", () => {
    const zero = computeRivian({ ...inputValues(fakeRecs()), "W!B19": 0 }).cost;
    expect(zero.invest[0].have).toBeCloseTo(zero.allIn, 6);
    expect(c.invest[0].growth).toBeGreaterThan(0);
    expect(c.invest[1].have).toBeGreaterThan(c.invest[0].have);
    expect(c.invest[2].have).toBeGreaterThan(c.invest[1].have);
  });
  it("untouched after 2033: grows at the second return, today's dollars from 2026, 4% rule", () => {
    const u = c.untouched[0];
    expect(u.worth).toBeCloseTo(c.invest[1].have * 1.07 ** 15, 6);
    expect(u.today).toBeCloseTo(u.worth / 1.03 ** 22, 6);
    expect(u.income).toBeCloseTo(u.today * 0.04, 6);
    expect(c.age65.years).toBe(65 - 38);
  });
  it("sentences from inside the text are inputs", () => {
    const s = sentences(r);
    expect(s.W_B8).toMatch(/^Loan payments \(\$\d{3} × 60\)$/);
    expect(s.W_B9).toBe("Insurance ($250 × 60)");
    expect(s.W_B23).toMatch(/would add another \$2–5k to the spending side\.$/);
    expect(s.W_B26).toMatch(/^If I sell the car for 22k after 5 years, .* drive a car for 5 years \(\d+ \/ month to drive it\) and would have no car\. $/);
  });
  it("demo mode's formula check lands within 1% everywhere", () => {
    const d = demoRecords(new Date(2026, 10, 23));
    const cells = goalCells(d);
    const rr = computeRivian(inputValues(d));
    for (const [k, , get] of CHECKS) expect(Math.abs(get(rr) / cells[k].value - 1), k).toBeLessThan(0.01);
  });
});

describe("values from records", () => {
  it("a later goal record wins per cell; edits win over the sheet; Plan income only when linked", () => {
    const recs = [R("goal", GOAL), R("goal", { tool: "rivian", cells: cellsOf("extra", { resale: 26000 }) }), R("goalin", { tool: "rivian", values: { "M!C5": 101000 } })];
    expect(inputValues(recs)["X!resale"]).toBe(26000);
    expect(inputValues(recs)["X!extrasLow"]).toBe(2000);
    expect(inputValues(recs)["M!C5"]).toBe(101000);
    expect(inputValues(recs, { "M!C3": 60000 })["M!C3"]).toBe(60000);
    expect(inputValues(recs)["M!C3"]).toBe(56000);
  });
  it("every input has a label and a kind", () => {
    for (const x of INPUTS) { expect(x.label.length).toBeGreaterThan(2); expect(["money", "pct", "int"]).toContain(x.kind); }
  });
});

describe("savings tracker", () => {
  const st = (o) => trackSettings({ track: o });
  it("manual entries against the HYSA plan; ahead / behind for the latest month", () => {
    const recs = [R("goalbal", { tool: "rivian", month: "2027-01", amount: 1000 }), R("goalbal", { tool: "rivian", month: "2027-02", amount: 1900 }),
      R("goalbal", { tool: "rivian", month: "2027-02", amount: 2100 })]; // newest edit for February wins
    const rows = trackRows(recs, st({ source: "manual", start: "2027-01" }), 0.0312, 1000, 24, "2027-03");
    expect(rows.length).toBe(24);
    expect(rows[0].planned).toBeCloseTo(1000, 6);
    expect(rows[1].planned).toBeCloseTo(1000 * 1.0026 + 1000, 6);
    expect(rows[1].actual).toBe(2100);
    expect(rows[2].actual).toBeNull(); // March: nothing typed
    expect(rows[5].actual).toBeNull(); // the future never has an actual
    const s = trackStatus(rows);
    expect(s.month).toBe("2027-02");
    expect(s.word).toBe("ahead");
    expect(s.diff).toBeCloseTo(2100 - 2002.6, 6);
  });
  it("an account's month-end balance minus what was already there", () => {
    const recs = [R("account", { name: "Fake HYSA", kind: "savings", order: 0 }, { id: "acct-fake-hysa" }),
      R("bal", { accountId: "acct-fake-hysa", month: "2027-01", amount: 5500 }), R("bal", { accountId: "acct-fake-hysa", month: "2027-03", amount: 7000 })];
    const rows = trackRows(recs, st({ source: "account", accountId: "acct-fake-hysa", start: "2027-01", baseline: 5000 }), 0, 1000, 3, "2027-03");
    expect(rows.map((x) => x.actual)).toEqual([500, 500, 2000]);
    expect(rows[1].carried).toBe(true);
    expect(trackStatus(rows).word).toBe("behind");
  });
  it("default start is January 2027", () => {
    expect(trackSettings({}).start).toBe("2027-01");
    expect(trackSettings({}).source).toBe("manual");
  });
});

// ---------------- the app ----------------
const KEY = "K".repeat(48);
const URL_ = "https://script.google.com/macros/s/TESTID/exec";
const PASS = "fake passphrase for tests only";
let be;
const setWidth = (w) => Object.defineProperty(window, "innerWidth", { value: w, configurable: true });
const open = async () => { window.location.hash = "#/app/budget"; render(<App />); return screen.findByTestId("hx-app", {}, { timeout: 4000 }); };
const handle = () => collectionsFor("budget").find((c) => c.name === "data");
const allCells = () => [...be.sheets.keys()].flatMap((name) => be.rows(name).flatMap((r) => Object.values(r).map(String)));
async function wipeBudget() {
  await db.open();
  const mine = (await db.all()).filter((r) => r.app === "budget");
  await db.deleteMany(mine.map((r) => r.pk));
  for (const k of await db.metaKeys("cursor:budget")) await db.delMeta(k);
  await data.hydrate();
}
beforeAll(async () => { await db.open(); await vault.init(); if (!vault.setupDone) await vault.setup(PASS); });
beforeEach(async () => {
  vi.spyOn(sync, "start").mockImplementation(() => {});
  cleanup();
  window.localStorage.clear();
  await wipeBudget();
  if (!vault.unlocked) await vault.unlock(PASS);
  resetStoreCache();
  window.location.hash = "";
  setSyncStatus({ pending: 0, lastSync: null, errors: [], configured: false, lastError: null, backendVersion: null });
  setWidth(390);
  be = createBackend({ key: KEY });
  window.fetch = be.fetch;
  window.localStorage.setItem("grimoire:sync:config", JSON.stringify({ url: URL_, key: KEY }));
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

const goGoals = async () => { await open(); fireEvent.click(screen.getByTestId("hx-tab-goals")); return screen.findByTestId("hx-goals"); };

describe("Goals screen", () => {
  it("demo: the whole tool renders live, with three views", async () => {
    setDemoOn(true);
    await goGoals();
    expect(screen.getByTestId("rv-C13").textContent).toBe("$100,000 / Year");
    expect(screen.getByTestId("rv-B64").textContent).toMatch(/^If I save half of my monthly increase @ \$100,000\/year in a HYSA = \$[\d,]+ down payment/);
    expect(screen.getByTestId("rv-y120").querySelectorAll("tbody tr").length).toBe(6);
    expect(screen.getByTestId("goal-link-toggle").checked).toBe(false); // off by default
    fireEvent.click(screen.getByTestId("goal-view-cost"));
    expect((await screen.findByTestId("rc-B2")).textContent).toMatch(/^With the Miata sold and the \$[\d,]+ down payment, the all-in cost over 7 years is about \$[\d,]+00:$/);
    expect(screen.getByTestId("rc-check")).toBeTruthy();
    fireEvent.click(screen.getByTestId("goal-view-progress"));
    expect((await screen.findByTestId("gp-word")).textContent).toMatch(/(Ahead|Behind) by \$[\d,]+/);
  });

  it("change a typed number: everything follows; back to the sheet's number", async () => {
    setDemoOn(true);
    await goGoals();
    const before = screen.getByTestId("rv-E8").textContent;
    fireEvent.click(screen.getByTestId("gv-M!C5"));
    const ed = await screen.findByTestId("gi-editor");
    expect(ed.textContent).toMatch(/On the sheet: \$100,000\.00/);
    fireEvent.change(screen.getByTestId("gi-input"), { target: { value: "104,000" } });
    fireEvent.click(screen.getByTestId("gi-save"));
    await waitFor(() => expect(screen.getByTestId("rv-C13").textContent).toBe("$104,000 / Year"));
    expect(screen.getByTestId("rv-E8").textContent).not.toBe(before);
    fireEvent.click(screen.getByTestId("gv-M!C5"));
    fireEvent.click(await screen.findByTestId("gi-reset"));
    await waitFor(() => expect(screen.getByTestId("rv-C13").textContent).toBe("$100,000 / Year"));
    expect(screen.getByTestId("rv-E8").textContent).toBe(before);
  });

  it("percent inputs are typed as percents; junk is refused", async () => {
    setDemoOn(true);
    await goGoals();
    fireEvent.click(screen.getByTestId("gv-M!F83"));
    expect(screen.getByTestId("gi-input").value).toBe("7");
    fireEvent.change(screen.getByTestId("gi-input"), { target: { value: "seven" } });
    fireEvent.click(screen.getByTestId("gi-save"));
    expect(screen.getByTestId("gi-error").textContent).toMatch(/Numbers only/);
    fireEvent.change(screen.getByTestId("gi-input"), { target: { value: "6.25%" } });
    fireEvent.click(screen.getByTestId("gi-save"));
    await waitFor(() => expect(screen.getByTestId("gv-M!F83").textContent).toBe("6.25%"));
  });

  it("Use my Plan's income: Current and Take home follow the Plan, and switch back", async () => {
    setDemoOn(true);
    await goGoals();
    expect(screen.getByTestId("gv-M!C3").textContent).toBe("$56,000.00");
    fireEvent.click(screen.getByTestId("goal-link-toggle"));
    // demo Plan: 78,000 gross, 26 checks; take-home per check = 3,000 − (320 + 184 + 43 + 45 + 8) = 2,400
    await waitFor(() => expect(screen.getByTestId("gv-M!C3").textContent).toBe("$62,400.00"));
    expect(screen.getByTestId("gv-M!C2").textContent).toBe("$78,000.00");
    fireEvent.click(screen.getByTestId("gv-M!C3"));
    expect(await screen.findByTestId("gi-linked")).toBeTruthy();
    fireEvent.click(screen.getByTestId("gi-editor-close"));
    fireEvent.click(screen.getByTestId("goal-link-toggle"));
    await waitFor(() => expect(screen.getByTestId("gv-M!C3").textContent).toBe("$56,000.00"));
  });

  it("progress: type a month's number; set the tracker to an account", async () => {
    setDemoOn(true);
    await goGoals();
    fireEvent.click(screen.getByTestId("goal-view-progress"));
    const rows = await screen.findByTestId("gp-rows");
    const first = rows.querySelector("button.hx-line");
    fireEvent.click(first);
    fireEvent.change(await screen.findByTestId("gp-amount"), { target: { value: "1234" } });
    fireEvent.click(screen.getByTestId("gp-entry-save"));
    expect(await within(await screen.findByTestId("gp-rows")).findByText("$1,234")).toBeTruthy();
    fireEvent.click(screen.getByTestId("gp-setup"));
    fireEvent.click(await screen.findByTestId("gp-src-account"));
    fireEvent.change(screen.getByTestId("gp-acct"), { target: { value: "demo-acct-1" } });
    fireEvent.change(screen.getByTestId("gp-baseline"), { target: { value: "1000" } });
    fireEvent.click(screen.getByTestId("gp-save"));
    await waitFor(() => expect(screen.getByTestId("gp-source").textContent).toMatch(/Demo Savings's month-end balance minus \$1,000/));
  });

  it("real records: empty until the seed, then the seed's numbers; the Sheet sees none of them", async () => {
    await goGoals();
    expect(screen.getByTestId("goal-empty")).toBeTruthy();
    expect(screen.getByTestId("gv-M!C5").textContent).toBe("–");
    cleanup();
    resetStoreCache();
    await handle().put("seed-goal-0001", { Type: "goal", Data: GOAL });
    await goGoals();
    expect(screen.queryByTestId("goal-empty")).toBeNull();
    expect(screen.getByTestId("rv-C20").textContent).toBe("$110000 / Year");
    fireEvent.click(screen.getByTestId("gv-M!C8"));
    fireEvent.change(await screen.findByTestId("gi-input"), { target: { value: "98765" } });
    fireEvent.click(screen.getByTestId("gi-save"));
    await waitFor(() => expect(screen.getByTestId("rv-C20").textContent).toBe("$98765 / Year"));
    await act(async () => { await sync.syncNow("all"); });
    expect(be.rows("budget_dataenc").length).toBe(2);
    const cells = allCells();
    for (const secret of ["98765", "110000", "56000", "rivian", "Rivian", "goalin", "Miata"]) expect(cells.some((c) => c.includes(secret)), secret).toBe(false);
  });
});
