// @vitest-environment node
// The Hoard round B5, backend 0.9.0: the script-written public market tab (charter section 4).
// The real Grim_Market.gs runs against the simulated Sheets environment with a simulated UrlFetchApp that
// serves MADE-UP series in FRED's CSV layout (never real figures in a test).
import { describe, it, expect, beforeEach } from "vitest";
import { createBackend } from "./sim/sheetsSim.js";

const KEY = "K".repeat(48);
const DAY = 86400000;
const iso = (t) => new Date(t).toISOString().slice(0, 10);
const T0 = Date.UTC(2020, 0, 2); // a Thursday

// Made-up series. Weekly: 200 Thursdays from 2020-01-02, 3.00 + 0.01 a week. Daily 10-year: weekdays only,
// 2.000 + 0.001 a day, with "." on every 20th day (FRED's mark for a holiday). Daily Fed funds: every day 1.5,
// except 1.6 on Thursdays.
function fakeCsv(id) {
  const lines = [`observation_date,${id}`];
  if (id === "MORTGAGE30US") for (let i = 0; i < 200; i++) lines.push(`${iso(T0 + i * 7 * DAY)},${(3 + i * 0.01).toFixed(2)}`);
  if (id === "DGS10") for (let k = 0; k < 1450; k++) { const t = T0 - 14 * DAY + k * DAY, wd = new Date(t).getUTCDay(); if (wd === 0 || wd === 6) continue; lines.push(`${iso(t)},${k % 20 === 0 ? "." : (2 + k * 0.001).toFixed(3)}`); }
  if (id === "DFF") for (let k = 0; k < 1450; k++) { const t = T0 - 14 * DAY + k * DAY; lines.push(`${iso(t)},${new Date(t).getUTCDay() === 4 ? "1.60" : "1.50"}`); }
  return lines.join("\n") + "\n";
}
const fredFake = (url) => ({ code: 200, text: fakeCsv(new URL(url).searchParams.get("id")) });

let b;
beforeEach(() => { b = createBackend({ key: KEY }); b.urlFetch = fredFake; });
const rows = () => b.rows("budget_market");
const sync = (items) => b.post({ key: KEY, action: "sync", items });

describe("parsing and weekly averages", () => {
  it("reads FRED's CSV: header skipped, '.' and blanks skipped, sorted by date", () => {
    const out = b.run("grimMarketParseCsv_")("observation_date,DGS10\r\n2024-01-03,4.1\n2024-01-01,.\n2024-01-02,\n2024-01-02,4.0\nnot,a,row\n");
    expect(JSON.parse(JSON.stringify(out))).toEqual([["2024-01-02", 4], ["2024-01-03", 4.1]]);
  });
  it("averages the daily values of the 7 days ending on each weekly date", () => {
    const weeks = [["2024-01-11", 7], ["2024-01-18", 7]];
    const daily = [["2024-01-04", 1], ["2024-01-05", 2], ["2024-01-08", 3], ["2024-01-11", 4], ["2024-01-12", 100]];
    const avg = b.run("grimMarketWeekAvg_")(weeks, daily);
    // week ending Jan 11 covers Jan 5–11: (2 + 3 + 4) / 3 = 3 (Jan 4 is 7 days back, outside); week ending Jan 18: 100 only
    expect(avg["2024-01-11"]).toBe(3);
    expect(avg["2024-01-18"]).toBe(100);
    expect(b.run("grimMarketWeekAvg_")([["2024-03-01", 1]], daily)["2024-03-01"]).toBe(null);
  });
});

describe("grimMarketFetchNow fills budget_market", () => {
  it("one row per week, standard envelope then the four columns, values kept as text, neutral ids", () => {
    b.run("grimMarketFetchNow")();
    expect(b.headers("budget_market")).toEqual(["Id", "CreatedAt", "UpdatedAt", "SyncedAt", "Deleted", "SchemaVersion", "Date", "Mortgage30", "Treasury10", "FedFunds"]);
    const r = rows();
    expect(r).toHaveLength(200);
    expect(r[0]).toMatchObject({ Id: "mk-2020-01-02", Date: "2020-01-02", Mortgage30: "3", Deleted: 0, SchemaVersion: 1 });
    expect(typeof r[0].Date).toBe("string"); // never turned into a Sheets date
    expect(r[5].Mortgage30).toBe("3.05");
    // the 10-year for the week ending 2020-02-06, worked out here independently from the made-up daily values:
    const want = (() => { const v = []; for (let k = 0; k < 1450; k++) { const t = T0 - 14 * DAY + k * DAY, wd = new Date(t).getUTCDay(); if (wd === 0 || wd === 6 || k % 20 === 0) continue; if (t > Date.UTC(2020, 1, 6) - 7 * DAY && t <= Date.UTC(2020, 1, 6)) v.push(2 + Number((k * 0.001).toFixed(3))); } return Math.round((v.reduce((a, x) => a + x, 0) / v.length) * 1000) / 1000; })();
    expect(Number(r[5].Treasury10)).toBeCloseTo(want, 6);
    // Fed funds: 6 days at 1.5 and the Thursday at 1.6 → 1.514 (rounded to 3 places)
    expect(r[5].FedFunds).toBe("1.514");
    const p = JSON.parse(b.props.GRIMOIRE_MARKET_LAST);
    expect(p).toMatchObject({ weeks: 200, written: 200, latest: iso(T0 + 199 * 7 * DAY) });
    expect(b.fetched.map((u) => new URL(u).searchParams.get("id"))).toEqual(["MORTGAGE30US", "DGS10", "DFF"]);
  });

  it("running again with the same data rewrites nothing; a revised week is the only row rewritten", () => {
    b.run("grimMarketFetchNow")();
    const before = rows();
    const writes = b.stats.rowsWritten;
    b.run("grimMarketFetchNow")();
    expect(b.stats.rowsWritten).toBe(writes);
    expect(JSON.parse(b.props.GRIMOIRE_MARKET_LAST).written).toBe(0);
    b.urlFetch = (url) => { const r = fredFake(url); if (url.includes("MORTGAGE30US")) r.text = r.text.replace("2020-01-09,3.01", "2020-01-09,3.11"); return r; };
    b.run("grimMarketFetchNow")();
    const after = rows();
    expect(JSON.parse(b.props.GRIMOIRE_MARKET_LAST).written).toBe(1);
    expect(after[1].Mortgage30).toBe("3.11");
    expect(after[1].UpdatedAt).toBeGreaterThan(before[1].UpdatedAt);
    expect(after[1].SyncedAt).toBeGreaterThan(Math.max(...before.map((x) => x.SyncedAt)));
    expect(after[1].CreatedAt).toBe(before[1].CreatedAt);
    expect(after[2]).toEqual(before[2]);
  });

  it("a FRED error or an answer that is not the series writes nothing", () => {
    b.urlFetch = (url) => (url.includes("DFF") ? { code: 500, text: "oops" } : fredFake(url));
    expect(() => b.run("grimMarketFetchNow")()).toThrow(/FRED answered 500 for DFF/);
    expect(b.sheets.has("budget_market")).toBe(false);
    b.urlFetch = (url) => (url.includes("DGS10") ? { code: 200, text: "<html>Service unavailable</html>" } : fredFake(url));
    expect(() => b.run("grimMarketFetchNow")()).toThrow(/did not look like the series/);
    expect(b.sheets.has("budget_market")).toBe(false);
    b.urlFetch = null; // no network at all
    expect(() => b.run("grimMarketTrigger")()).toThrow();
    expect(b.lock.held).toBe(false); // the lock is always released
  });

  it("waits for a device that holds the lock instead of writing under it", () => {
    b.lock.held = true;
    expect(() => b.run("grimMarketFetchNow")()).toThrow(/busy/);
    expect(b.sheets.has("budget_market")).toBe(false);
  });

  it("grimInstallMarketWeekly sets one Friday trigger and replaces its own on a re-run (backup trigger untouched)", () => {
    b.run("grimInstallWeeklyBackup")();
    b.run("grimInstallMarketWeekly")();
    b.run("grimInstallMarketWeekly")();
    expect(b.triggers.filter((t) => t.fn === "grimMarketTrigger")).toEqual([{ fn: "grimMarketTrigger", day: "FRIDAY", hour: 6 }]);
    expect(b.triggers.filter((t) => t.fn === "grimBackupTrigger")).toHaveLength(1);
  });
});

describe("devices read the market tab but can never write it", () => {
  const FIELDS = ["Date", "Mortgage30", "Treasury10", "FedFunds"];
  const rec = (id) => ({ id, createdAt: 1, updatedAt: 9e12, deleted: 0, schemaVersion: 1, cols: { Date: "2099-01-01", Mortgage30: "0.1", Treasury10: "", FedFunds: "" } });
  it("a device pull gets every row (as text), with the cursor", () => {
    b.run("grimMarketFetchNow")();
    const r = sync([{ app: "budget", coll: "market", fields: FIELDS, since: 0, pull: true, records: [] }]);
    const item = r.items[0];
    expect(item.records).toHaveLength(200);
    expect(item.records[0].cols).toEqual({ Date: "2020-01-02", Mortgage30: "3", Treasury10: item.records[0].cols.Treasury10, FedFunds: item.records[0].cols.FedFunds });
    const again = sync([{ app: "budget", coll: "market", fields: FIELDS, since: item.cursor, pull: true, records: [] }]);
    expect(again.items[0].records).toHaveLength(0);
  });
  it("before the first fetch a pull is simply empty and creates no tab", () => {
    const r = sync([{ app: "budget", coll: "market", fields: FIELDS, since: 0, pull: true, records: [] }]);
    expect(r.items[0].records).toEqual([]);
    expect(b.sheets.has("budget_market")).toBe(false);
  });
  it("a device write is refused (plain or 'enc' name) and nothing is touched", () => {
    b.run("grimMarketFetchNow")();
    const before = JSON.stringify(rows());
    expect(sync([{ app: "budget", coll: "market", fields: FIELDS, since: 0, records: [rec("mk-2099-01-01")] }]).items[0].error).toBe("read_only_collection");
    expect(sync([{ app: "budget", coll: "marketenc", fields: ["Payload"], since: 0, records: [rec("mk-2020-01-02")] }]).items[0].error).toBe("read_only_collection");
    expect(JSON.stringify(rows())).toBe(before);
    expect(b.sheets.has("budget_marketenc")).toBe(false);
  });
  it("The Hoard's own encrypted tabs still accept writes", () => {
    const r = sync([{ app: "budget", coll: "dataenc", fields: ["Payload"], since: 0, records: [{ id: "abcdefgh1", createdAt: 1, updatedAt: 2, deleted: 0, schemaVersion: 1, cols: { Payload: "scrambled" } }] }]);
    expect(r.items[0].acked).toEqual(["abcdefgh1"]);
  });
});
