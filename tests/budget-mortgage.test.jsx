// The Hoard, round B5: Mortgage (loan, escrow history, what-ifs, break-even) and the public market tab.
// FAKE DATA ONLY: every loan number and market value here is made up (charter section 5). Engine results are
// checked against the standard amortization formula, written out beside each test.
import { describe, it, expect, beforeAll, beforeEach, afterEach, vi } from "vitest";
import { render, screen, fireEvent, cleanup, configure, waitFor, act } from "@testing-library/react";
import App from "../src/shell/App.jsx";
import { sync, db, data, vault, collectionsFor, publicCollection } from "../src/core/index.js";
import { setSyncStatus } from "../src/core/syncStatus.js";
import { createBackend } from "./sim/sheetsSim.js";
import { makeDevice, PASS as DPASS, KEY as DKEY } from "./helpers/device.js";
import * as M from "../src/apps/budget/mortgage.js";
import { planForMonth, balanceAt as planBalanceAt, monthOf, addMonths } from "../src/apps/budget/plan.js";
import { makeDerive } from "../src/apps/budget/actuals.js";
import { RECORD_FIELDS, MARKET_FIELDS, COLLECTIONS } from "../src/apps/budget/schema.js";
import { demoRecords } from "../src/apps/budget/demo.js";
import { resetStoreCache, setDemoOn } from "../src/apps/budget/store.js";

configure({ asyncUtilTimeout: 5000 });

// $200,000 at 6% for 30 years, first payment January 2025 (made up).
const L = (o = {}) => M.normalizeLoan({ amount: 200000, rate: 0.06, termMonths: 360, start: "2025-01", ...o });
const r = (id, type, d, t = 1) => ({ id, type, data: d, updatedAt: t, createdAt: t });

describe("amortization, hand-checked", () => {
  it("payment = P·r / (1 − (1+r)^−n) = 200,000 × 0.005 / (1 − 1.005^−360) = $1,199.10", () => {
    expect(M.payment(200000, 0.06, 360)).toBe(1199.1);
    expect(M.payment(120000, 0, 120)).toBe(1000); // 0%: just divide
  });
  it("month 1: interest 200,000 × 0.5% = $1,000.00, principal $199.10, owed $199,800.90", () => {
    const s = M.schedule(L());
    expect(s.rows[0]).toEqual({ month: "2025-01", interest: 1000, principal: 199.1, extra: 0, paid: 1199.1, balance: 199800.9 });
  });
  it("after 12 payments: 200,000 × 1.005^12 − 1,199.10 × (1.005^12 − 1) / 0.005 = $197,543.99", () => {
    const s = M.schedule(L());
    const want = 200000 * 1.005 ** 12 - 1199.1 * (1.005 ** 12 - 1) / 0.005;
    expect(Math.abs(s.rows[11].balance - want)).toBeLessThan(0.05); // cent rounding each month
    expect(M.balanceAt(s, L(), "2025-12")).toBe(197543.99);
  });
  it("exactly 360 payments; the last one takes the rounding cents; total interest = 360 × 1,199.10 − 200,000 ± cents", () => {
    const s = M.schedule(L());
    expect(s.rows).toHaveLength(360);
    expect(s.payoff).toBe("2054-12");
    expect(Math.abs(s.totalInterest - (360 * 1199.1 - 200000))).toBeLessThan(2);
  });
  it("the closing month owes the full amount, earlier is unknown, after payoff 0", () => {
    const s = M.schedule(L());
    expect(M.balanceAt(s, L(), "2024-12")).toBe(200000);
    expect(M.balanceAt(s, L(), "2024-11")).toBe(null);
    expect(M.balanceAt(s, L(), "2060-01")).toBe(0);
  });
  it("extra principal comes straight off the balance, once or every month", () => {
    const once = M.schedule(L({ extras: [{ id: "a", month: "2025-01", amount: 1000, monthly: false }] }));
    expect(once.rows[0].balance).toBe(198800.9);
    expect(once.rows[1].interest).toBe(994); // 198,800.90 × 0.5%
    const monthly = M.schedule(L({ extras: [{ id: "b", month: "2025-02", amount: 100, monthly: true }] }));
    expect(monthly.rows[0].extra).toBe(0);
    expect(monthly.rows[1].extra).toBe(100);
    expect(monthly.rows[50].extra).toBe(100);
    expect(monthly.payoff < "2054-12").toBe(true);
  });
  it("names what is missing instead of guessing", () => {
    expect(M.loanIssues(M.normalizeLoan({}))).toEqual(["original amount", "rate", "term", "first payment month"]);
    expect(M.schedule(M.normalizeLoan({ amount: 1 }))).toBe(null);
  });
});

describe("escrow, the Plan line and the Balances account", () => {
  const recs = () => [
    r("hx-loan-1", "loan", { amount: 200000, rate: 0.06, termMonths: 360, start: "2025-01", accountId: "acct-m", lineId: "line-m", followLine: true }),
    r("e1", "escrow", { effective: "2024-12", taxes: 300, insurance: 100, other: 0 }),
    r("e2", "escrow", { effective: "2025-07", taxes: 330, insurance: 110, other: 10 }),
    r("s1", "section", { name: "House/Car", kind: "spend", order: 0 }),
    r("lv1", "linev", { lineId: "line-m", effective: "2024-06", name: "Fake mortgage", sectionId: "s1", amount: 1500, cadence: "monthly" }),
    r("acct-m", "account", { name: "Fake Mortgage", kind: "mortgage", order: 0 }),
  ];
  it("escrow is effective-dated: each month uses the version in force", () => {
    expect(M.escrowAt(recs(), "2025-06").total).toBe(400);
    expect(M.escrowAt(recs(), "2025-07").total).toBe(450);
    expect(M.escrowAt(recs(), "2024-11")).toBe(null);
    expect(M.monthPayment(recs(), M.loanOf(recs()), "2025-06").total).toBe(1599.1);
  });
  it("the Plan's line follows P&I + escrow from the first payment; before it, the typed amount", () => {
    const line = (m) => planForMonth(recs(), m).sections[0].lines[0];
    expect(line("2024-12")).toMatchObject({ amount: 1500 });
    expect(line("2024-12").fromLoan).toBeUndefined();
    expect(line("2025-06")).toMatchObject({ amount: 1599.1, fromLoan: true, typedAmount: 1500 });
    expect(line("2025-07").amount).toBe(1649.1); // the escrow change moves the plan from its month on
    expect(planForMonth(recs(), "2025-07").totals.spendThisMonth).toBe(1649.1);
    const off = recs().map((x) => (x.type === "loan" ? { ...x, data: { ...x.data, followLine: false } } : x));
    expect(planForMonth(off, "2025-07").sections[0].lines[0].amount).toBe(1500);
  });
  it("Balances: the linked account comes from the schedule unless a balance is typed for that month", () => {
    const list = recs();
    const d = makeDerive(list);
    expect(planBalanceAt(list, "acct-m", "2025-12", d)).toMatchObject({ amount: 197543.99, source: "schedule", carried: false });
    const typed = [...list, r("b1", "bal", { accountId: "acct-m", month: "2025-12", amount: 190000 })];
    expect(planBalanceAt(typed, "acct-m", "2025-12", makeDerive(typed))).toMatchObject({ amount: 190000, source: "manual" });
    expect(planBalanceAt(typed, "acct-m", "2026-01", makeDerive(typed)).source).toBe("schedule"); // only that month
  });
});

describe("extra principal vs a savings account", () => {
  it("interest saved and an earlier payoff", () => {
    const w = M.whatIf(L(), "2025-01", 200, { apy: 0.04, tax: 0.22 });
    expect(w.interestSaved).toBeGreaterThan(50000);
    expect(w.monthsSooner).toBeGreaterThan(80);
    expect(w.alt.payoff).toBe(M.addM(w.base.payoff, -w.monthsSooner));
  });
  it("at the savings rate that matches the loan's rate after tax, both ways tie (within cents)", () => {
    // prepaying earns (1 + 0.06/12)^12 − 1 = 6.168% a year, untaxed; a savings account taxed at 22% needs 6.168 / 0.78
    const first = M.whatIf(L({ saleDate: "2031-12" }), "2027-01", 200, { tax: 0.22 });
    expect(first.matchApy).toBeCloseTo(((1 + 0.06 / 12) ** 12 - 1) / 0.78, 10);
    const tie = M.whatIf(L({ saleDate: "2031-12" }), "2027-01", 200, { apy: first.matchApy, tax: 0.22 });
    expect(Math.abs(tie.advantage)).toBeLessThan(1);
    expect(M.whatIf(L({ saleDate: "2031-12" }), "2027-01", 200, { apy: 0.02, tax: 0.22 }).advantage).toBeGreaterThan(0);
    expect(M.whatIf(L({ saleDate: "2031-12" }), "2027-01", 200, { apy: 0.12, tax: 0 }).advantage).toBeLessThan(0);
  });
  it("with a planned sale the comparison stops at the sale", () => {
    expect(M.whatIf(L({ saleDate: "2031-12" }), "2027-01", 200, {}).horizon).toBe("2031-12");
    expect(M.whatIf(L(), "2027-01", 0, {})).toBe(null);
  });
});

describe("refinance: the rate you need", () => {
  const sold = L({ saleDate: "2031-12" });
  it("same rate, no costs, the same months left: nothing changes", () => {
    const x = M.refiAt(L(), "2026-12", { closing: 0, rate: 0.06, termMonths: 336 });
    expect(x.monthly).toBe(0);
    expect(Math.abs(x.net)).toBeLessThan(1);
  });
  it("with $0 costs the 'rate needed' sits just under the current rate (why the card now asks for the cost)", () => {
    // a fresh 30-year loan pays principal down more slowly, so at the SAME rate you are slightly behind by the sale
    const need = M.breakEvenRate(sold, "2026-12", { closing: 0, termMonths: 360 });
    expect(need).toBeLessThan(0.06);
    expect(need).toBeGreaterThan(0.0595);
  });
  it("saved by the date = interest saved − the cost (cash), and it breaks even the month the interest saved reaches the cost", () => {
    const x = M.refiAt(sold, "2026-12", { closing: 5000, rate: 0.05, termMonths: 360 });
    expect(x.balance).toBe(M.balanceAt(M.schedule(sold), sold, "2026-12"));
    expect(x.newPay).toBe(M.payment(x.balance, 0.05, 360));
    expect(x.monthly).toBe(Math.round((1199.1 - x.newPay) * 100) / 100);
    expect(x.months).toBe(60);
    // worked out independently: month by month interest on each balance
    let ob = x.balance, nb = x.balance, saved = 0, be = null, k = 0;
    while (k < 60) { k++; const io = ob * 0.005, inn = nb * (0.05 / 12); saved += io - inn; ob += io - 1199.1; nb += inn - x.newPay; if (be == null && saved >= 5000) be = k; }
    expect(Math.abs(x.net - (saved - 5000))).toBeLessThan(0.05);
    expect(x.breakEvenMonths).toBe(be);
    expect(x.breakEvenDate).toBe(M.addM("2026-12", be));
  });
  it("the rate you need earns back exactly the cost by the date; just above it loses; it drops as the date nears", () => {
    const refi = { closing: 5000, termMonths: 360 };
    const need = M.breakEvenRate(sold, "2026-12", refi);
    expect(need).toBeGreaterThan(0.04);
    expect(need).toBeLessThan(0.06);
    const at = M.refiAt(sold, "2026-12", { ...refi, rate: need });
    expect(Math.abs(at.net)).toBeLessThan(5);
    expect(at.breakEvenMonths == null || at.breakEvenMonths >= 59).toBe(true);
    expect(M.refiAt(sold, "2026-12", { ...refi, rate: need + 0.001 }).net).toBeLessThan(0);
    expect(M.breakEvenRate(sold, "2027-12", refi)).toBeLessThan(need);
    expect(M.breakEvenRate(L({ saleDate: "2027-01" }), "2026-12", { closing: 50000, termMonths: 360 })).toBe(null);
  });
  it("the card's own date wins over the planned sale", () => {
    const own = L({ saleDate: "2031-12", refi: { by: "2028-06" } });
    expect(M.refiBy(own)).toBe("2028-06");
    expect(M.refiAt(own, "2026-12", { closing: 5000, rate: 0.05, termMonths: 360 }).months).toBe(18);
    expect(M.refiAt(own, "2026-12", { closing: 5000, rate: 0.05, termMonths: 360, by: "2029-12" }).months).toBe(36);
  });
  it("the target is the rate you need (only once a cost is typed), or a typed rate", () => {
    const auto = L({ saleDate: "2031-12", refi: { closing: 5000, termMonths: 360 } });
    expect(M.targetRateAt(auto, "2026-12")).toBe(M.breakEvenRate(auto, "2026-12", auto.refi));
    expect(M.targetRateAt(L({ saleDate: "2031-12" }), "2026-12")).toBe(null);
    expect(M.targetRateAt(L({ target: { mode: "manual", rate: 0.05 } }), "2026-12")).toBe(0.05);
  });
});

describe("chart window: ranges, pinch-zoom, drag", () => {
  const rows = M.demoMarket(new Date(2026, 10, 30));
  const n = rows.length;
  it("1–11 months, 1 year, 5 years, All", () => {
    expect(M.RANGE_KEYS).toEqual(["1m", "2m", "3m", "4m", "5m", "6m", "7m", "8m", "9m", "10m", "11m", "1y", "5y", "all"]);
    const weeks = (k) => { const [s, e] = M.windowFor(rows, k); return e - s + 1; };
    expect(weeks("1m")).toBeGreaterThanOrEqual(4); expect(weeks("1m")).toBeLessThanOrEqual(5);
    expect(weeks("6m")).toBeGreaterThanOrEqual(26); expect(weeks("6m")).toBeLessThanOrEqual(27);
    expect(weeks("all")).toBe(n);
    for (const k of M.RANGE_KEYS) expect(M.windowFor(rows, k)[1]).toBe(n - 1);
  });
  it("pinching in halves the weeks around the fingers; out widens into older history; never fewer than 4 weeks", () => {
    expect(M.zoomWindow([200, 300], n, 0.5, 0.5)).toEqual([225, 275]);
    expect(M.zoomWindow([200, 300], n, 0.5, 1)).toEqual([250, 300]);
    expect(M.zoomWindow([200, 300], n, 2, 0.5)).toEqual([112, 312]); // 200 weeks wide, pushed back from the end
    expect(M.zoomWindow([0, n - 1], n, 3, 0.5)).toEqual([0, n - 1]);
    const tiny = M.zoomWindow([300, 310], n, 0.01, 0.5);
    expect(tiny[1] - tiny[0]).toBe(3);
  });
  it("dragging moves the window without changing its width and stops at the ends", () => {
    expect(M.panWindow([200, 300], n, -0.5)).toEqual([150, 250]);
    expect(M.panWindow([200, 300], n, 5)).toEqual([n - 101, n - 1]);
    expect(M.panWindow([10, 110], n, -1)).toEqual([0, 100]);
  });
});

describe("market series", () => {
  const rows = [
    { date: "2024-01-04", m30: 7, t10: 4, ff: 5.3 }, { date: "2024-01-11", m30: 7, t10: 5, ff: 5.3 },
    { date: "2024-01-18", m30: 6, t10: 4, ff: 5.3 }, { date: "2024-01-25", m30: 6.5, t10: 4.5, ff: 5.3 }, { date: "2024-02-01", m30: 6, t10: 3, ff: 5.3 },
  ];
  it("spread, its trailing 4-week average and the 10-year needed = target − spread", () => {
    const s = M.marketSeries(rows, L({ target: { mode: "manual", rate: 0.055 } }));
    expect(s.map((x) => x.spread)).toEqual([3, 2, 2, 2, 3]);
    expect(s.map((x) => x.spread4)).toEqual([3, 2.5, 2.333, 2.25, 2.25]);
    expect(s[4].needed).toBe(3.25); // 5.5 − 2.25
    expect(s[4].mine).toBe(6);
    expect(M.marketSeries(rows, null)[4]).toMatchObject({ target: null, needed: null, mine: null });
  });
  it("reads tab records (newest edit wins for a date) and picks a range, thinned, keeping the last week", () => {
    const list = [{ Date: "2024-01-04", Mortgage30: 7, Treasury10: 4, FedFunds: null, updatedAt: 1 }, { Date: "2024-01-04", Mortgage30: 7.1, Treasury10: 4, FedFunds: 5, updatedAt: 2 }, { Date: "junk" }];
    expect(M.marketRows(list)).toEqual([{ date: "2024-01-04", m30: 7.1, t10: 4, ff: 5 }]);
    const many = M.demoMarket(new Date(2026, 10, 30));
    expect(many.length).toBe(313);
    expect(M.rangeRows(many, "1y").length).toBeGreaterThanOrEqual(52); // a year of Thursdays: 52 or 53
    expect(M.rangeRows(many, "1y").length).toBeLessThanOrEqual(53);
    const all = M.rangeRows(many, "all", 100);
    expect(all.length).toBeLessThanOrEqual(100);
    expect(all.at(-1)).toBe(many.at(-1));
  });
});

describe("records and the public collection", () => {
  it("market is declared public (readable, never encrypted); the loan has a neutral id; demo ids are demo-", () => {
    expect(COLLECTIONS.find((c) => c.name === "market")).toEqual({ name: "market", fields: MARKET_FIELDS, publicData: true });
    expect(M.LOAN_ID).toBe("hx-loan-1");
    const d = demoRecords(new Date(2026, 10, 30));
    expect(d.every((x) => String(x.id).startsWith("demo-"))).toBe(true);
    const loan = M.loanOf(d);
    expect(M.loanReady(loan)).toBe(true);
    expect(loan.followLine).toBe(true);
  });
  it("core: the app gets a read-only handle; the market is not part of the Vault's move, export or re-key", () => {
    const h = publicCollection("budget", "market");
    // registered by the shell when the app tests render; register here too in case this test runs alone
    expect(h === null || (h.readOnly && typeof h.list === "function" && h.put === undefined)).toBe(true);
    expect(collectionsFor("budget").some((c) => c.name === "market")).toBe(false);
  });

  it("two devices: the Sheet's market rows reach a device even with the Vault locked, and a device never sends any", async () => {
    const backend = createBackend({ key: DKEY });
    const csv = (id) => ["observation_date," + id, ...Array.from({ length: 150 }, (_, i) => `${new Date(Date.UTC(2023, 0, 5) + i * 7 * 86400000).toISOString().slice(0, 10)},${id === "MORTGAGE30US" ? 6 : id === "DGS10" ? 4 : 5}`)].join("\n");
    backend.urlFetch = (url) => ({ code: 200, text: csv(new URL(url).searchParams.get("id")) });
    backend.run("grimMarketFetchNow")();
    const dev = makeDevice(backend, { name: "phone", apps: ["budget"] });
    await dev.boot();
    const mk = dev.defineCollection({ app: "budget", name: "market", fields: MARKET_FIELDS, publicData: true });
    dev.defineCollection({ app: "budget", name: "data", fields: RECORD_FIELDS, alwaysVault: true });
    try {
      await dev.vault.setup(DPASS);
      dev.vault.lock();
      await dev.sync.syncNow("all");
      const list = await mk.list();
      expect(list).toHaveLength(150);
      expect(list[0]).toMatchObject({ Date: "2023-01-05", Mortgage30: 6, Treasury10: 4, FedFunds: 5 });
      expect(mk.put).toBeUndefined();
      expect(dev.calls.flatMap((c) => c.items || []).filter((i) => i.coll === "market").every((i) => i.records.length === 0)).toBe(true);
      expect(dev.collectionsFor("budget").map((c) => c.name)).toEqual(["data"]);
    } finally { dev.sync.stop(); }
  });
});

// ---------------- the screen ----------------
const KEY = "K".repeat(48);
const URL_ = "https://script.google.com/macros/s/TESTID/exec";
const PASS = "fake passphrase for tests only";
let be;
const open = async (tab) => { window.location.hash = "#/app/budget"; render(<App />); await screen.findByTestId("hx-app", {}, { timeout: 4000 }); fireEvent.click(screen.getByTestId(`hx-tab-${tab}`)); };
const handle = () => collectionsFor("budget").find((c) => c.name === "data");
const type = (id, v) => { const el = screen.getByTestId(id); fireEvent.focus(el); fireEvent.change(el, { target: { value: v } }); fireEvent.blur(el); };
async function wipeBudget() {
  await db.open();
  const mine = (await db.all()).filter((x) => x.app === "budget");
  await db.deleteMany(mine.map((x) => x.pk));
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
  Object.defineProperty(window, "innerWidth", { value: 390, configurable: true });
  be = createBackend({ key: KEY });
  window.fetch = be.fetch;
  window.localStorage.setItem("grimoire:sync:config", JSON.stringify({ url: URL_, key: KEY }));
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe("Mortgage screen", () => {
  it("demo: the made-up loan, this month, escrow, both what-ifs and the made-up market charts", async () => {
    setDemoOn(true);
    await open("mortgage");
    await screen.findByTestId("mt-loan");
    expect(screen.getByTestId("mt-pi").textContent).toMatch(/^\$1,453\.76/); // 230,000 at 6.5% for 30 years
    expect(screen.getByTestId("mt-total").textContent).toBe("$1,828.76"); // + escrow 280 + 95
    expect(screen.getByTestId("mt-balance").textContent).toMatch(/^\$[\d,]+$/);
    expect(screen.getByTestId("esc-" + addMonths(monthOf(), -6))).toBeTruthy();
    expect(screen.getByTestId("wi-verdict").textContent).toMatch(/comes out \$[\d,]+ ahead|About the same/);
    expect(screen.getByTestId("rf-breakeven").textContent).toMatch(/You need \d\.\d{3}% or lower to earn back \$6,000 by /);
    expect(screen.getByTestId("rf-row-need")).toBeTruthy();
    expect(screen.getByTestId("rf-row-m25").textContent).toMatch(/saved/);
    // break even by the sale itself: the sale column is about $0 and it says to pick an earlier month
    expect(screen.getByTestId("rf-salesave").textContent).toMatch(/by the sale in .* you would save \$\d+ .*pick an earlier break-even month/);
    // break even two years from now, sale still 4½ years out: the rate you need goes down and the saving by the sale is real
    const sale = M.loanOf(demoRecords()).saleDate;
    const by = addMonths(monthOf(), 24);
    fireEvent.change(screen.getByTestId("rf-by-y"), { target: { value: by.slice(0, 4) } });
    fireEvent.change(screen.getByTestId("rf-by-m"), { target: { value: by.slice(5) } });
    await waitFor(() => expect(screen.getByTestId("rf-salesave").textContent).not.toMatch(/pick an earlier/));
    const saved = Number(screen.getByTestId("rf-need-sale").textContent.replace(/[$,]/g, ""));
    expect(saved).toBeGreaterThan(1000);
    expect(screen.getByTestId("rf-table").textContent).toMatch(new RegExp(`Saved by the sale \\(${["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"][Number(sale.slice(5)) - 1]} ${sale.slice(0, 4)}\\)`));
    expect(screen.getByTestId("rf-cell-need").textContent).toBe(screen.getByTestId("rf-need-sale").textContent + " saved");
    expect(screen.getByTestId("mt-chart-rates")).toBeTruthy();
    expect(screen.getByTestId("mt-chart-needed")).toBeTruthy();
    expect(screen.getByTestId("mt-market").textContent).toMatch(/made-up market data/);
    expect(screen.getByTestId("mt-needed").textContent).toMatch(/^\d+\.\d\d%$/);
    expect(screen.getByTestId("mt-chart-needed").textContent).toMatch(/What the 10-year Treasury yield needs to do/);
    expect(screen.getByTestId("mt-spread-help").textContent).toMatch(/gap between the 30-year mortgage average and the 10-year Treasury yield/);
    fireEvent.click(screen.getByTestId("mt-range-all"));
    expect(screen.getByTestId("mt-chart-rates").querySelectorAll("polyline").length).toBeGreaterThan(3);
    fireEvent.click(screen.getByTestId("mt-range-3m"));
    expect(screen.getByTestId("mt-range-3m").getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByTestId("mt-window").textContent).toMatch(/ – /);
    // the Plan's mortgage line and the Balances account follow the loan
    fireEvent.click(screen.getByTestId("hx-tab-plan"));
    expect((await screen.findByTestId("line-amount-Mortgage (P&I + escrow)")).textContent).toBe("$1,828.76");
    expect(screen.getByTestId("line-loan-Mortgage (P&I + escrow)")).toBeTruthy();
    fireEvent.click(screen.getByTestId("hx-tab-balances"));
    expect((await screen.findByTestId("acct-src-Demo Mortgage")).textContent).toBe("from the loan schedule");
  });

  it("set up a made-up loan: P&I $1,199.10, escrow makes it $1,599.10; saved only as scrambled rows; the market tab arrives by sync", async () => {
    await open("mortgage");
    await screen.findByTestId("mt-empty");
    expect(screen.getByTestId("mt-nomarket")).toBeTruthy();
    fireEvent.click(screen.getByTestId("mt-setup"));
    fireEvent.change(await screen.findByTestId("le-amount"), { target: { value: "200,000" } });
    fireEvent.change(screen.getByTestId("le-rate"), { target: { value: "6" } });
    fireEvent.change(screen.getByTestId("le-years"), { target: { value: "30" } });
    fireEvent.click(screen.getByTestId("le-save"));
    expect((await screen.findByTestId("mt-pi")).textContent).toMatch(/^\$1,199\.10/);
    expect(screen.getByTestId("mt-interest").textContent).toBe("$1,000"); // first payment is this month
    expect(screen.getByTestId("mt-principal").textContent).toBe("$199");
    expect(screen.getByTestId("mt-balance").textContent).toBe("$199,801");
    fireEvent.click(screen.getByTestId("esc-add"));
    fireEvent.change(await screen.findByTestId("ee-taxes"), { target: { value: "300" } });
    fireEvent.change(screen.getByTestId("ee-insurance"), { target: { value: "100" } });
    fireEvent.click(screen.getByTestId("ee-save"));
    await waitFor(() => expect(screen.getByTestId("mt-total").textContent).toBe("$1,599.10"));
    // the what-if and refinance boxes save on the loan record
    type("wi-extra", "200");
    await waitFor(() => expect(screen.getByTestId("wi-saved").textContent).toMatch(/^\$[\d,]+$/));
    expect(screen.getByTestId("rf-breakeven").textContent).toMatch(/Type what the refinance would cost/);
    expect(screen.queryByTestId("rf-rate")).toBe(null);
    type("rf-closing", "5000");
    fireEvent.click(screen.getByTestId("rf-by-pick")); // no planned sale on this loan: pick the month here
    await waitFor(() => expect(screen.getByTestId("rf-breakeven").textContent).toMatch(/You need \d\.\d{3}% or lower to earn back \$5,000/));
    type("rf-rate", "5");
    await waitFor(() => expect(screen.getByTestId("rf-monthly").textContent).toMatch(/^\$\d+/));
    expect(screen.getByTestId("rf-months").textContent).toMatch(/months \(|not by /); // 24 months is too short for $5,000 at 5% here
    await waitFor(async () => expect((await handle().list()).find((x) => x.Type === "loan").Data).toMatchObject({ amount: 200000, rate: 0.06, termMonths: 360, whatif: { extra: 200 }, refi: { rate: 0.05, closing: 5000 } }));
    // sync: loan and escrow reach the Sheet scrambled; the market comes down; nothing is sent to the market tab
    be.urlFetch = (url) => { const id = new URL(url).searchParams.get("id"); return { code: 200, text: ["observation_date," + id, ...Array.from({ length: 120 }, (_, i) => `${new Date(Date.UTC(2024, 0, 4) + i * 7 * 86400000).toISOString().slice(0, 10)},${id === "MORTGAGE30US" ? "6.50" : id === "DGS10" ? "4.25" : "4.00"}`)].join("\n") }; };
    be.run("grimMarketFetchNow")();
    const marketBefore = JSON.stringify(be.rows("budget_market"));
    await act(async () => { await sync.syncNow("all"); });
    await waitFor(() => expect(screen.getByTestId("mt-m30").textContent).toBe("6.50%"), { timeout: 6000 });
    expect(screen.getByTestId("mt-spread").textContent).toBe("2.25%");
    expect(screen.getByTestId("mt-chart-rates")).toBeTruthy();
    expect(screen.getByTestId("mt-market").textContent).not.toMatch(/made-up/);
    const sheet = JSON.stringify(be.rows("budget_dataenc"));
    expect(be.rows("budget_dataenc").map((x) => x.Id)).toContain("hx-loan-1");
    for (const secret of ["200000", "1199", "escrow", "loan\"", "insurance"]) expect(sheet.includes(secret), secret).toBe(false);
    expect(be.sheets.has("budget_data")).toBe(false);
    expect(JSON.stringify(be.rows("budget_market"))).toBe(marketBefore);
  }, 20000);

  it("demo mode with an older demo store offers the made-up loan, and Clear demo data leaves real records alone", async () => {
    setDemoOn(true);
    // an older demo store without a loan
    const key = "grimoire:budget:demo";
    const st = JSON.parse(window.localStorage.getItem(key));
    st.records = st.records.filter((x) => x.type !== "loan" && x.type !== "escrow");
    window.localStorage.setItem(key, JSON.stringify(st));
    resetStoreCache();
    await open("mortgage");
    fireEvent.click(await screen.findByTestId("mt-demo-loan"));
    expect((await screen.findByTestId("mt-pi")).textContent).toMatch(/^\$1,453\.76/);
    expect((await handle().list()).some((x) => x.Type === "loan")).toBe(false);
  });
});

describe("saved by the sale, with an earlier break-even month (0.16.2)", () => {
  it("at the rate needed by month 24, the months from 24 to the sale are savings: the run to the sale = the run to month 24 + what follows", () => {
    const loan = L({ saleDate: "2031-12" });
    const refi = { closing: 5000, termMonths: 360, by: "2028-12" };
    const need = M.breakEvenRate(loan, "2026-12", refi);
    const toBy = M.refiAt(loan, "2026-12", { ...refi, rate: need });
    const toSale = M.refiAt(loan, "2026-12", { ...refi, rate: need, by: "2031-12" });
    expect(toBy.months).toBe(24);
    expect(Math.abs(toBy.net)).toBeLessThan(5);
    expect(toSale.months).toBe(60);
    expect(toSale.net).toBeGreaterThan(2000); // three more years of interest saved, costs already earned back
    expect(toSale.breakEvenMonths).toBeLessThanOrEqual(24);
    expect(toSale.monthly).toBe(toBy.monthly);
  });
});

describe("The Hoard's home-screen icon (0.16.3)", () => {
  it("the tile shows the charcoal chest icon (an SVG in The Hoard's gold on its grey), name unchanged", async () => {
    window.location.hash = "";
    render(<App />);
    const tile = await screen.findByTestId("tile-budget");
    expect(tile.textContent).toBe("The Hoard");
    const img = tile.querySelector("img.gr-tile-img");
    expect(img).toBeTruthy();
    expect(img.getAttribute("src")).toMatch(/svg/);
    const fs = await import("node:fs");
    const svg = fs.readFileSync(`${process.cwd()}/src/apps/budget/icon.svg`, "utf8");
    expect(svg).toMatch(/^<svg [^>]*viewBox="0 0 120 120"/);
    expect(svg).toContain('fill="#3A3A3C"'); // The Hoard's grey tile
    expect(svg).toContain("#E3B23C"); // The Hoard's gold
    expect(svg).toContain("#242426"); // charcoal chest
    expect(svg).not.toMatch(/<script|<image|href=/);
  });
});
