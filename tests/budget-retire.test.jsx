// The Hoard, round B4: Retirement (FIRE calculator, scenarios, pinned Current plan).
// FAKE DATA ONLY: every number here is made up (charter section 5). Each engine test is checked against a
// hand formula (future value of yearly deposits, present value of yearly withdrawals), written out beside it.
import { describe, it, expect, beforeAll, beforeEach, afterEach, vi } from "vitest";
import { render, screen, fireEvent, cleanup, act, configure, waitFor } from "@testing-library/react";
import App from "../src/shell/App.jsx";
import { sync, db, data, vault, collectionsFor } from "../src/core/index.js";
import { setSyncStatus } from "../src/core/syncStatus.js";
import { createBackend } from "./sim/sheetsSim.js";
import { makeDevice, PASS as DPASS, KEY as DKEY } from "./helpers/device.js";
import { normalize, problems, simulate, project, solveTarget, earliestAge, needAt, realRate, nominalAt, contribNow, fvAnnuity, pvAnnuityDue } from "../src/apps/budget/retire.js";
import { newScenario, pinnedId, resolved, scenariosOf, PIN_ID } from "../src/apps/budget/retscen.js";
import { RECORD_FIELDS, fromRecord } from "../src/apps/budget/schema.js";
import { demoRecords } from "../src/apps/budget/demo.js";
import { resetStoreCache, setDemoOn } from "../src/apps/budget/store.js";

configure({ asyncUtilTimeout: 4000 });

const roth = (start, extra = {}) => ({ id: "a1", name: "Fake Roth", tax: "roth", start, ...extra });
const base = (o = {}) => normalize({ ageNow: 40, retireAge: 50, lifeAge: 60, inflation: 0, retPre: 0.07, retPost: 0.07, spend: 0, spread: 0.02, extraTo: "a1", accounts: [roth(100000)], ...o });

describe("retirement math, hand-checked", () => {
  it("growth only: $100,000 for 10 years at 7% = 100,000 × 1.07^10 = $196,715.14", () => {
    const r = simulate(base());
    expect(r.atRetire).toBeCloseTo(196715.14, 2);
    expect(r.rows[0]).toMatchObject({ age: 40, start: 100000 });
    expect(r.rows.at(-1).age).toBe(60);
  });

  it("yearly deposits at year end: $6,000 for 10 years at 7% = 6,000 × (1.07^10 − 1) / 0.07 = $82,898.69", () => {
    const r = simulate(base({ accounts: [roth(0, { contrib: 6000 })] }));
    expect(r.atRetire).toBeCloseTo(82898.69, 2);
    expect(fvAnnuity(6000, 0.07, 10)).toBeCloseTo(82898.69, 2);
  });

  it("% of pay with raises: 10% of $50,000, 2% raises, 0% return, 3 years = 5,000 + 5,100 + 5,202", () => {
    const r = simulate(base({ ageNow: 40, retireAge: 43, retPre: 0, raise: 0.02, salary: 50000, accounts: [roth(0, { contribMode: "pct", contrib: 0.1, match: 0.03 })] }));
    // plus the employer's 3%: 1,500 + 1,530 + 1,560.60
    expect(r.atRetire).toBeCloseTo(15302 + 4590.6, 6);
  });

  it("withdrawals at the start of each year: $28,000 for 10 years at 7% needs 28,000 × (1 − 1.07^−10) / 0.07 × 1.07 = $210,426.50", () => {
    const s = base({ spend: 28000 });
    const t = solveTarget(s);
    expect(t.need).toBeCloseTo(210426.50, 1);
    expect(pvAnnuityDue(28000, 0.07, 10)).toBeCloseTo(210426.50, 2);
    // the gap 210,426.50 − 196,715.14 = 13,711.37 closes with x × (1.07^10 − 1)/0.07 = 13,711.37 → x = $992.40 a year
    expect(t.extra).toBeCloseTo(992.40, 1);
    expect(t.have).toBeCloseTo(196715.14, 2);
    // and with that extra the money lasts exactly: ends at 0
    expect(simulate(s, { extra: t.extra }).end).toBeCloseTo(0, 0);
  });

  it("not enough runs out, and says when", () => {
    const r = simulate(base({ spend: 28000 }));
    expect(r.lasts).toBe(false);
    expect(r.runsOut).toBe(59); // 196,715 covers 9 full years of 28,000 at 7%, not the 10th
  });

  it("today's dollars: real return = 1.07 / 1.03 − 1, and back to that year's dollars", () => {
    expect(realRate(0.07, 0.03)).toBeCloseTo(0.0388349515, 9);
    const s = base({ inflation: 0.03 });
    const r = simulate(s);
    expect(r.atRetire).toBeCloseTo(100000 * (1.07 / 1.03) ** 10, 4);
    // in 10 years' dollars that is just 100,000 × 1.07^10
    expect(nominalAt(s, 50, r.atRetire)).toBeCloseTo(196715.14, 2);
  });

  it("traditional money is grossed up: $20,000 to spend at 20% tax = $25,000 out of the account a year", () => {
    const s = base({ spend: 20000, tradTax: 0.2, accounts: [{ ...roth(100000), tax: "trad" }] });
    const t = solveTarget(s);
    expect(t.need).toBeCloseTo(pvAnnuityDue(25000, 0.07, 10), 1);
    expect(t.floor).toBe(true); // 196,715 is already more than the 187,881 needed
    const r = simulate(s);
    expect(r.rows[10]).toMatchObject({ age: 50 });
    expect(r.rows[10].out).toBeCloseTo(25000, 6);
    expect(r.rows[10].tax).toBeCloseTo(5000, 6);
  });

  it("brokerage: only the gains part is taxed, and the basis is tracked", () => {
    // retire now with $100,000, half of it gains, 15% tax, spend $8,500 once: gross g with g − 0.15 × 0.5 × g = 8,500 → g = 9,189.19
    const s = normalize({ ageNow: 60, retireAge: 60, lifeAge: 61, inflation: 0, retPre: 0, retPost: 0, spend: 8500, cgTax: 0.15, accounts: [{ id: "b", name: "Fake brokerage", tax: "taxable", start: 100000, basisPct: 0.5 }] });
    const r = simulate(s);
    expect(r.rows[0].out).toBeCloseTo(8500 / (1 - 0.075), 6);
    expect(r.end).toBeCloseTo(100000 - 8500 / 0.925, 6);
    // a brand-new deposit has no gains: no tax
    const s2 = normalize({ ...s, accounts: [{ ...s.accounts[0], basisPct: 1 }] });
    expect(simulate(s2).rows[0].tax).toBeCloseTo(0, 9);
  });

  it("withdrawal order: cash, then brokerage, then traditional, Roth, HSA", () => {
    const s = normalize({ ageNow: 60, retireAge: 60, lifeAge: 62, inflation: 0, retPost: 0, cashRet: 0, spend: 1000, tradTax: 0,
      accounts: [{ id: "h", name: "H", tax: "hsa", start: 1000 }, { id: "r", name: "R", tax: "roth", start: 1000 }, { id: "c", name: "C", tax: "cash", start: 500 }, { id: "t", name: "T", tax: "trad", start: 1000 }, { id: "b", name: "B", tax: "taxable", start: 300 }] });
    const r = simulate(s);
    // year 1: 500 cash + 300 brokerage + 200 traditional; year 2: the other 800 traditional + 200 Roth
    expect(r.end).toBeCloseTo(3800 - 2000, 6);
    const byId = Object.fromEntries(r.byAcct.map((b) => [b.id, b.bal]));
    expect(byId).toMatchObject({ c: 500, b: 300, t: 1000 }); // at retirement, before any withdrawal
  });

  it("Social Security cuts what has to come out, from its start age", () => {
    const s = base({ spend: 30000, ssAmount: 12000, ssAge: 55 });
    const r = simulate(s);
    expect(r.rows[10].need).toBe(30000); // 50
    expect(r.rows[15].need).toBe(18000); // 55
    expect(r.rows[15].ss).toBe(12000);
  });

  it("early-access gap: retiring at 50 with only a Roth draws locked money every year to 59", () => {
    const s = base({ spend: 10000, lifeAge: 70 });
    const r = simulate(s);
    expect(r.gap.map((g) => g.age)).toEqual([50, 51, 52, 53, 54, 55, 56, 57, 58, 59]);
    expect(r.gap[0].amount).toBeCloseTo(10000, 6);
    // with enough cash and brokerage first, no gap
    const s2 = base({ spend: 10000, lifeAge: 70, accounts: [roth(100000), { id: "c", name: "Fake cash", tax: "cash", start: 100000 }], cashRet: 0 });
    expect(simulate(s2).gap).toEqual([]);
  });

  it("earliest age: the first retirement age whose money lasts", () => {
    const s = base({ spend: 28000 });
    const e = earliestAge(s);
    expect(e.age).toBe(51); // at 50 it runs out at 59 (above); one more year of growth is enough
    expect(simulate({ ...s, retireAge: 50 }).lasts).toBe(false);
    expect(e.run.lasts).toBe(true);
    expect(earliestAge(base({ spend: 1e7 }))).toBeNull();
  });

  it("bands: returns minus and plus the spread", () => {
    const p = project(base());
    expect(p.low.atRetire).toBeCloseTo(100000 * 1.05 ** 10, 4);
    expect(p.high.atRetire).toBeCloseTo(100000 * 1.09 ** 10, 4);
  });

  it("nothing saved yet: the need is priced as one tax-free pot", () => {
    const s = base({ spend: 28000, accounts: [] });
    expect(needAt(s)).toBeCloseTo(210426.50, 0);
    expect(solveTarget(s).extra).toBeCloseTo(210426.50 / fvAnnuity(1, 0.07, 10), 0);
  });

  it("missing or impossible inputs are named, never guessed", () => {
    expect(problems(normalize({}))).toEqual(["your age now", "the age you want to retire", "spending a year in retirement"]);
    expect(problems(base({ retireAge: 35 }))).toEqual(["retirement age is below your age now"]);
    expect(problems(base({ lifeAge: 50 }))).toEqual(["life expectancy must be above the retirement age"]);
    expect(problems(base())).toEqual([]);
    const n = normalize({ accounts: [{ tax: "nonsense", contrib: "x" }, null] });
    expect(n.accounts).toEqual([expect.objectContaining({ tax: "trad", contrib: 0, contribMode: "amount" })]);
  });

  it("contributions now: yours and the employer's, a year", () => {
    const s = base({ salary: 80000, accounts: [roth(0, { contribMode: "pct", contrib: 0.06, match: 0.03 }), { id: "b", tax: "taxable", contrib: 1200 }] });
    expect(contribNow(s)).toEqual({ user: 4800 + 1200, match: 2400 });
  });
});

describe("scenarios as records", () => {
  let n = 0;
  const R = (type, d, extra = {}) => ({ id: `r${++n}`, type, data: d, createdAt: n, updatedAt: n, ...extra });
  it("a new scenario takes the investment accounts from Balances (linked) and the Plan's pay", () => {
    const recs = [R("account", { name: "Fake 401k", kind: "k401", order: 0 }, { id: "acc-k" }), R("account", { name: "Fake checking", kind: "checking", order: 1 }),
      R("account", { name: "Fake brokerage", kind: "brokerage", order: 2 }, { id: "acc-b" }), R("income", { effective: "2000-01", grossYear: 65000, checksPerYear: 26, lines: [] })];
    let k = 0;
    const s = newScenario(recs, "Test", () => `id${++k}`);
    expect(s.salary).toBe(65000);
    expect(s.accounts.map((a) => [a.name, a.tax, a.fromAccountId])).toEqual([["Fake 401k", "trad", "acc-k"], ["Fake brokerage", "taxable", "acc-b"]]);
    expect(s.extraTo).toBe("id1");
    expect(s.ageNow).toBeNull();
  });
  it("linked accounts start from their latest balance, carried forward if needed", () => {
    const recs = [R("account", { name: "Fake IRA", kind: "ira" }, { id: "acc-i" }), R("bal", { accountId: "acc-i", month: "2026-01", amount: 12345 })];
    const { s, from } = resolved(recs, { accounts: [{ id: "x", tax: "roth", fromAccountId: "acc-i", start: 999 }, { id: "y", tax: "roth", start: 50 }] }, "2026-04");
    expect(s.accounts.map((a) => a.start)).toEqual([12345, 50]);
    expect(from.x).toEqual({ month: "2026-01", carried: true });
  });
  it("the pin: newest edit wins, and a deleted scenario is never pinned", () => {
    const a = R("retscen", { name: "A" }), b = R("retscen", { name: "B" });
    expect(pinnedId([a, b, R("retpin", { scenarioId: a.id }, { id: PIN_ID, updatedAt: 5 }), R("retpin", { scenarioId: b.id }, { id: "other", updatedAt: 9 })])).toBe(b.id);
    expect(pinnedId([a, R("retpin", { scenarioId: "gone" })])).toBe("");
    expect(scenariosOf([b, a]).map((x) => x.data.name)).toEqual(["A", "B"]);
  });
  it("demo: two made-up scenarios, the first pinned, both ready to calculate", () => {
    const recs = demoRecords(new Date(2026, 5, 15));
    expect(scenariosOf(recs).length).toBe(2);
    expect(pinnedId(recs)).toBe("demo-retscen-1");
    const { s } = resolved(recs, scenariosOf(recs)[0].data, "2026-06");
    expect(problems(s)).toEqual([]);
    expect(s.accounts.find((a) => a.name === "Demo Robo IRA").start).toBeGreaterThan(10000); // from the demo's Balances
  });
});

// ---------------- save and pin across devices (the real core, two simulated devices) ----------------
describe("save and pin across devices", () => {
  it("phone saves and pins; tablet sees the same Current plan, pins another; phone follows. The Sheet sees only scrambled rows.", async () => {
    const backend = createBackend({ key: DKEY });
    const mk = async (name, type) => {
      const d = makeDevice(backend, { name, type, apps: ["budget"] });
      await d.boot();
      d.col = d.defineCollection({ app: "budget", name: "data", fields: RECORD_FIELDS, alwaysVault: true });
      return d;
    };
    const phone = await mk("phone", "phone"), tablet = await mk("tablet", "tablet");
    try {
      await phone.vault.setup(DPASS);
      const a = await phone.col.put(null, { Type: "retscen", Data: { name: "Fake plan A", ageNow: 30, retireAge: 55, lifeAge: 90, spend: 40000 } });
      const b = await phone.col.put(null, { Type: "retscen", Data: { name: "Fake plan B", ageNow: 30, retireAge: 50, lifeAge: 90, spend: 40000 } });
      await phone.col.put(PIN_ID, { Type: "retpin", Data: { scenarioId: a.id } });
      await phone.sync.syncNow("all");
      await tablet.sync.syncNow("all");
      await tablet.vault.unlock(DPASS);
      const onTablet = (await tablet.col.list()).map(fromRecord);
      expect(scenariosOf(onTablet).map((x) => x.data.name)).toEqual(["Fake plan A", "Fake plan B"]);
      expect(pinnedId(onTablet)).toBe(a.id);
      await tablet.col.put(PIN_ID, { Type: "retpin", Data: { scenarioId: b.id } });
      await tablet.sync.syncNow("all");
      await phone.sync.syncNow("all");
      expect(pinnedId((await phone.col.list()).map(fromRecord))).toBe(b.id);
      const sheet = JSON.stringify(backend.rows("budget_dataenc"));
      for (const secret of ["Fake plan", "retscen", "retpin", "40000"]) expect(sheet.includes(secret), secret).toBe(false);
      expect(backend.rows("budget_dataenc").map((r) => r.Id)).toContain(PIN_ID);
    } finally { phone.sync.stop(); tablet.sync.stop(); }
  });
});

// ---------------- the screen ----------------
const KEY = "K".repeat(48);
const URL_ = "https://script.google.com/macros/s/TESTID/exec";
const PASS = "fake passphrase for tests only";
let be;
const setWidth = (w) => Object.defineProperty(window, "innerWidth", { value: w, configurable: true });
const open = async () => { window.location.hash = "#/app/budget"; render(<App />); return screen.findByTestId("hx-app", {}, { timeout: 4000 }); };
const goRet = async () => { await open(); fireEvent.click(screen.getByTestId("hx-tab-retirement")); return screen.findByTestId("hx-retire"); };
const handle = () => collectionsFor("budget").find((c) => c.name === "data");
const type = (id, v) => { const el = screen.getByTestId(id); fireEvent.focus(el); fireEvent.change(el, { target: { value: v } }); fireEvent.blur(el); };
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

describe("Retirement screen", () => {
  it("demo: the pinned Current plan opens, all three modes and the chart work", async () => {
    setDemoOn(true);
    await goRet();
    expect(screen.getByTestId("ret-pinned").textContent).toMatch(/Current plan/);
    expect(screen.getByTestId("ret-select").value).toBe("demo-retscen-1");
    expect(screen.getByTestId("ret-egg").textContent).toMatch(/^\$[\d,]+ today's dollars$/);
    expect(screen.getByTestId("ret-egg-nominal").textContent).toMatch(/= \$[\d,]+ in \d{4} dollars/);
    expect(screen.getByTestId("ret-chart")).toBeTruthy();
    expect(screen.getByTestId("ret-early")).toBeTruthy();
    fireEvent.click(screen.getByTestId("ret-mode-target"));
    expect((await screen.findByTestId("ret-need")).textContent).toMatch(/^\$[\d,]+$/);
    expect(screen.getByTestId("ret-extra").textContent).toMatch(/a month (more|less) into Demo 401\(k\)|Enough already/);
    fireEvent.click(screen.getByTestId("ret-mode-earliest"));
    expect((await screen.findByTestId("ret-earliest")).textContent).toMatch(/Age \d+|Not before/);
    // the other scenario
    fireEvent.change(screen.getByTestId("ret-select"), { target: { value: "demo-retscen-2" } });
    await waitFor(() => expect(screen.getByTestId("ret-pin")).toBeTruthy());
  });

  it("the hand-check scenario from the device checks: $196,715 at 50, need $210,427, $83 a month more", async () => {
    await goRet();
    fireEvent.click(screen.getByTestId("ret-start"));
    await screen.findByTestId("ret-missing");
    expect(screen.getByTestId("ret-missing").textContent).toMatch(/your age now, the age you want to retire, spending a year in retirement/);
    type("ri-ageNow", "40"); type("ri-retireAge", "50"); type("ri-lifeAge", "60"); type("ri-spend", "28000");
    type("ri-inflation", "0"); type("ri-retPre", "7"); type("ri-retPost", "7");
    fireEvent.click(screen.getByTestId("ra-add"));
    fireEvent.change(await screen.findByTestId("ra-name"), { target: { value: "Fake Roth" } });
    fireEvent.change(screen.getByTestId("ra-tax"), { target: { value: "roth" } });
    fireEvent.click(screen.getByTestId("ra-src-typed"));
    fireEvent.change(screen.getByTestId("ra-start"), { target: { value: "100,000" } });
    fireEvent.click(screen.getByTestId("ra-save"));
    await waitFor(() => expect(screen.getByTestId("ret-egg").textContent).toBe("$196,715 today's dollars"));
    expect(screen.getByTestId("ret-egg-nominal").textContent).toMatch(/= \$196,715 in/); // 0% inflation: the same
    expect(screen.getByTestId("ret-lasts").textContent).toMatch(/Runs out at 59/);
    fireEvent.click(screen.getByTestId("ret-mode-target"));
    expect((await screen.findByTestId("ret-need")).textContent).toBe("$210,427");
    expect(screen.getByTestId("ret-extra").textContent).toBe("$83 a month more into Fake Roth");
    fireEvent.click(screen.getByTestId("ret-mode-earliest"));
    expect((await screen.findByTestId("ret-earliest")).textContent).toMatch(/^Age 51/);
    // every save has landed on the device before the next test wipes it
    await waitFor(async () => expect((await handle().list()).find((r) => r.Type === "retscen").Data.accounts.length).toBe(1));
    await waitFor(async () => expect((await handle().list()).some((r) => r.Type === "retpin")).toBe(true));
  });

  it("results follow while you type; the scenario is saved when you leave the box", async () => {
    setDemoOn(true);
    await goRet();
    const before = screen.getByTestId("ret-egg").textContent;
    const el = screen.getByTestId("ri-retireAge");
    fireEvent.focus(el);
    fireEvent.change(el, { target: { value: "60" } });
    await waitFor(() => expect(screen.getByTestId("ret-egg").textContent).not.toBe(before)); // live, not saved yet
    fireEvent.change(el, { target: { value: "sixty" } });
    expect(screen.getByText("Whole years only.")).toBeTruthy();
    fireEvent.change(el, { target: { value: "58" } });
    fireEvent.blur(el);
    cleanup();
    await goRet();
    expect(screen.getByTestId("ri-retireAge").value).toBe("58");
  });

  it("rename, duplicate, pin, delete", async () => {
    setDemoOn(true);
    await goRet();
    fireEvent.click(screen.getByTestId("ret-rename"));
    fireEvent.change(await screen.findByTestId("ret-ren-input"), { target: { value: "Fake base case" } });
    fireEvent.click(screen.getByTestId("ret-ren-save"));
    await waitFor(() => expect(screen.getByTestId("ret-select").selectedOptions[0].textContent).toBe("Fake base case (Current plan)"));
    fireEvent.click(screen.getByTestId("ret-dup"));
    await waitFor(() => expect(screen.getByTestId("ret-select").selectedOptions[0].textContent).toBe("Fake base case copy"));
    fireEvent.click(screen.getByTestId("ret-pin"));
    await waitFor(() => expect(screen.getByTestId("ret-pinned")).toBeTruthy());
    // opening again shows the pinned one
    cleanup();
    await goRet();
    expect(screen.getByTestId("ret-select").selectedOptions[0].textContent).toBe("Fake base case copy (Current plan)");
    fireEvent.click(screen.getByTestId("ret-delete"));
    expect((await screen.findByTestId("ret-del-sheet")).textContent).toMatch(/It is your Current plan/);
    fireEvent.click(screen.getByTestId("ret-del-yes"));
    await waitFor(() => expect(screen.getByTestId("ret-select").querySelectorAll("option").length).toBe(2));
    expect(screen.getByTestId("ret-pin")).toBeTruthy(); // nothing pinned now
  });

  it("real records: a scenario reaches the Sheet only as scrambled rows with neutral ids", async () => {
    await goRet();
    fireEvent.click(screen.getByTestId("ret-start"));
    await screen.findByTestId("ret-pinned"); // the first scenario becomes the Current plan
    type("ri-ageNow", "41"); type("ri-retireAge", "57"); type("ri-spend", "54321");
    await waitFor(async () => expect((await handle().list()).find((r) => r.Type === "retscen").Data.spend).toBe(54321));
    await act(async () => { await sync.syncNow("all"); });
    const rows = be.rows("budget_dataenc");
    expect(rows.length).toBe(2);
    expect(rows.map((r) => r.Id)).toContain("hx-pin-1");
    const text = JSON.stringify(rows);
    for (const secret of ["54321", "My plan", "retscen", "retpin", "ageNow"]) expect(text.includes(secret), secret).toBe(false);
  });
});
