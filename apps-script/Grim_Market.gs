// Grimoire backend: The Hoard's public market data (backend 0.9.0, round B5).
// Charter section 4, "script-written public data tabs": once a week this script fetches PUBLIC series from FRED
// (Federal Reserve Bank of St. Louis) and writes them to the readable tab budget_market with the standard
// envelope. Devices read that tab through the normal sync. Nothing personal is ever fetched or written here, and
// nothing here reads any other tab.
//
// Series (free, no API key, the public "fredgraph.csv" download):
//   MORTGAGE30US  Freddie Mac 30-year fixed average, weekly (usually Thursdays; Wednesdays in holiday weeks)
//   DGS10         10-year Treasury yield, daily
//   DFF           Fed funds effective rate, daily
// One row per Freddie Mac week: the 30-year average, and the averages of the daily 10-year and Fed funds values
// over the 7 days ending that day. Id "mk-<date>". Columns Date, Mortgage30, Treasury10, FedFunds (percent).
// Only rows whose values changed are rewritten (a week FRED revised, or this week's new row).
//
// Run by hand once from the editor: grimMarketFetchNow (Google asks for the "connect to an external service"
// permission the first time, then the tab fills), then grimInstallMarketWeekly (Fridays around 6 AM).

const GRIM_MARKET_TAB = "budget_market";
const GRIM_MARKET_FIELDS = ["Date", "Mortgage30", "Treasury10", "FedFunds"];
const GRIM_MARKET_SERIES = { m30: "MORTGAGE30US", t10: "DGS10", ff: "DFF" };
const GRIM_MARKET_URL = "https://fred.stlouisfed.org/graph/fredgraph.csv?id=";
const GRIM_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

// "observation_date,DGS10\n1962-01-02,4.06\n1962-01-03,." -> [["1962-01-02", 4.06], ...]. Missing values
// ("." or empty) are skipped. Anything that is not date,number is ignored (the header, blank lines).
function grimMarketParseCsv_(text) {
  const out = [];
  String(text || "").split(/\r?\n/).forEach(function (line) {
    const parts = line.split(",");
    if (parts.length < 2) return;
    const d = parts[0].trim(), v = parts[1].trim();
    if (!GRIM_DATE_RE.test(d) || v === "" || v === ".") return;
    const n = Number(v);
    if (isFinite(n)) out.push([d, n]);
  });
  out.sort(function (a, b) { return a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0; });
  return out;
}

function grimDayNum_(d) {
  return Math.round(Date.UTC(Number(d.slice(0, 4)), Number(d.slice(5, 7)) - 1, Number(d.slice(8, 10))) / 86400000);
}

function grimRound3_(n) {
  return Math.round(n * 1000) / 1000;
}

// Average of a daily series over the 7 days ending on each weekly date (two pointers, both lists sorted).
function grimMarketWeekAvg_(weeks, daily) {
  const out = {};
  let lo = 0, hi = 0, total = 0;
  const days = daily.map(function (x) { return grimDayNum_(x[0]); });
  weeks.forEach(function (w) {
    const end = grimDayNum_(w[0]);
    while (hi < daily.length && days[hi] <= end) { total += daily[hi][1]; hi++; }
    while (lo < hi && days[lo] <= end - 7) { total -= daily[lo][1]; lo++; }
    out[w[0]] = hi > lo ? grimRound3_(total / (hi - lo)) : null;
  });
  return out;
}

// The weekly rows from the three parsed series.
function grimMarketWeeks_(m30, t10, ff) {
  const tAvg = grimMarketWeekAvg_(m30, t10), fAvg = grimMarketWeekAvg_(m30, ff);
  return m30.map(function (w) { return { date: w[0], m30: w[1], t10: tAvg[w[0]], ff: fAvg[w[0]] }; });
}

function grimMarketFetchCsv_(seriesId) {
  const res = UrlFetchApp.fetch(GRIM_MARKET_URL + encodeURIComponent(seriesId), { muteHttpExceptions: true, followRedirects: true });
  const code = res.getResponseCode();
  if (code !== 200) throw new Error("FRED answered " + code + " for " + seriesId);
  const rows = grimMarketParseCsv_(res.getContentText());
  // an error page or an empty answer must never reach the tab
  if (rows.length < 100) throw new Error("FRED's answer for " + seriesId + " did not look like the series (" + rows.length + " rows), nothing was written");
  return rows;
}

const grimCellText_ = function (v) { return v === null || v === undefined ? "" : String(v); };

// Upserts the weekly rows into budget_market. Returns { weeks, written, latest }.
function grimMarketWrite_(ss, weeks, now) {
  const sh = grimGetTab_(ss, GRIM_MARKET_TAB, GRIM_MARKET_FIELDS, true);
  const tz = ss.getSpreadsheetTimeZone();
  const headers = grimHeaders_(sh);
  const hdr = Object.create(null);
  headers.forEach(function (h, i) { hdr[h] = i; });
  const rows = grimReadRows_(sh, headers.length);
  const index = Object.create(null);
  let maxSynced = 0;
  rows.forEach(function (r, i) {
    index[grimNormalize_(r[hdr.Id], tz)] = i;
    maxSynced = Math.max(maxSynced, grimNum_(r[hdr.SyncedAt], tz));
  });
  const batchTime = Math.max(now, maxSynced + 1);
  const dirtyRows = {}, appended = [];
  weeks.forEach(function (w) {
    const id = "mk-" + w.date;
    const cols = { Date: w.date, Mortgage30: grimCellText_(w.m30), Treasury10: grimCellText_(w.t10), FedFunds: grimCellText_(w.ff) };
    const at = index[id];
    let row;
    if (at !== undefined) {
      const cur = rows[at];
      const same = GRIM_MARKET_FIELDS.every(function (f) { return grimNormalize_(cur[hdr[f]], tz) === cols[f]; }) && grimNum_(cur[hdr.Deleted], tz) === 0;
      if (same) return;
      row = cur.slice();
      row[hdr.UpdatedAt] = Math.max(now, grimNum_(cur[hdr.UpdatedAt], tz) + 1);
    } else {
      row = headers.map(function () { return ""; });
      row[hdr.Id] = id;
      row[hdr.CreatedAt] = now;
      row[hdr.UpdatedAt] = now;
    }
    GRIM_MARKET_FIELDS.forEach(function (f) { row[hdr[f]] = cols[f]; });
    row[hdr.SyncedAt] = batchTime;
    row[hdr.Deleted] = 0;
    row[hdr.SchemaVersion] = 1;
    if (at !== undefined) { rows[at] = row; dirtyRows[at] = true; }
    else { rows.push(row); index[id] = rows.length - 1; appended.push(rows.length - 1); }
  });
  grimWriteChanged_(sh, headers, rows, dirtyRows, appended);
  SpreadsheetApp.flush();
  return { weeks: weeks.length, written: Object.keys(dirtyRows).length + appended.length, latest: weeks.length ? weeks[weeks.length - 1].date : "" };
}

// Fetch everything first; only when all three series arrived is anything written.
function grimMarketUpdate_() {
  const m30 = grimMarketFetchCsv_(GRIM_MARKET_SERIES.m30);
  const t10 = grimMarketFetchCsv_(GRIM_MARKET_SERIES.t10);
  const ff = grimMarketFetchCsv_(GRIM_MARKET_SERIES.ff);
  const r = grimMarketWrite_(grimSheet_(), grimMarketWeeks_(m30, t10, ff), Date.now());
  PropertiesService.getScriptProperties().setProperty("GRIMOIRE_MARKET_LAST", JSON.stringify({ at: Date.now(), weeks: r.weeks, written: r.written, latest: r.latest }));
  return r;
}

function grimMarketLocked_() {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(60000)) throw new Error("The script was busy (a device was syncing). Try again in a minute.");
  try {
    return grimMarketUpdate_();
  } finally {
    lock.releaseLock();
  }
}

// Run by hand from the editor: the first run asks for permission and fills the tab (about 2,900 weeks).
function grimMarketFetchNow() {
  const r = grimMarketLocked_();
  console.log("Market data: " + r.weeks + " weeks, " + r.written + " rows written, latest week " + r.latest);
  console.log("Backend version: " + GRIM_VERSION);
}

// Run by the weekly trigger.
function grimMarketTrigger() {
  try {
    const r = grimMarketLocked_();
    console.log("Market data updated: " + r.written + " rows written, latest week " + r.latest);
  } catch (e) {
    console.error("grim market fetch failed: " + (e && e.message));
    throw e; // shows as Failed in the Executions list
  }
}

// Run by hand, once, from the editor. Fridays around 6 AM (Freddie Mac publishes Thursdays, or Wednesday in a
// holiday week). Safe to run again: it replaces its own earlier trigger instead of adding a second one.
function grimInstallMarketWeekly() {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === "grimMarketTrigger") ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger("grimMarketTrigger").timeBased().onWeekDay(ScriptApp.WeekDay.FRIDAY).atHour(6).create();
  console.log("Weekly market data is set: Fridays around 6 AM.");
}
