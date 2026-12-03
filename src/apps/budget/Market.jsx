// Mortgage market tracker (round B5, spec 3.5). Public data only: the budget_market tab, filled weekly by the
// Apps Script from FRED. Two charts on one percent axis each:
//   1. Rates: your rate (flat), your target, the Freddie Mac 30-year average, the 10-year Treasury, Fed funds.
//   2. What the 10-year needs to do: the 10-year, the spread (30-year − 10-year) and the "10-year needed" line
//      = target − spread (trailing 4-week average).
import { useMemo, useState } from "react";
import { getItem, setItem } from "../../core/storage.js";
import { Seg } from "./ui.jsx";
import MarketChart, { dateLabel, pct } from "./MarketChart.jsx";
import { marketRows, marketSeries, rangeRows } from "./mortgage.js";
import { useMarket } from "./store.js";

// Validated categorical colors on the dark card (dataviz validator: blue / magenta / green pass every check).
// White lines are the typed-value lines (your rate, your target): solid = yours, dashed = target or needed.
const C = { m30: "#338ced", t10: "#e24d8b", spread: "#0aac23", ff: "var(--dim)", mine: "var(--hx-white)", target: "var(--hx-white)" };
const RANGES = [["1y", "1 year"], ["5y", "5 years"], ["all", "All"]];

export default function Market({ loan, ready }) {
  const mk = useMarket();
  const [range, setRangeState] = useState(() => { const r = getItem("budget", "mkrange", "1y"); return RANGES.some(([k]) => k === r) ? r : "1y"; });
  const setRange = (r) => { setRangeState(r); setItem("budget", "mkrange", r); };
  const base = useMemo(() => (mk.demo ? mk.demo : marketRows(mk.list)), [mk.demo, mk.list]);
  const shown = useMemo(() => marketSeries(rangeRows(base, range), ready ? loan : null), [base, range, loan, ready]);
  const all = useMemo(() => (base.length ? marketSeries(base.slice(-8), ready ? loan : null) : []), [base, loan, ready]);
  const last = all[all.length - 1];
  const ageDays = last ? Math.floor((Date.now() - Date.parse(`${last.date}T12:00:00Z`)) / 86400000) : null;

  return (
    <section className="hx-card" data-testid="mt-market">
      <div className="hx-card-head"><b>Market tracker</b>{mk.demo && <span className="hx-badge">made-up market data</span>}</div>
      {!mk.loaded && <p className="hx-dim">Reading market data…</p>}
      {mk.loaded && !base.length && (
        <p className="hx-dim" data-testid="mt-nomarket">No market data on this device yet. The Apps Script fills the <b>budget_market</b> tab from FRED once a week (the setup steps run <b>grimMarketFetchNow</b> once, then <b>grimInstallMarketWeekly</b>); it then arrives here with the next sync.</p>
      )}
      {last && <>
        <dl className="hx-kv" data-testid="mt-latest">
          <dt>30-year average <small>(Freddie Mac)</small></dt><dd data-testid="mt-m30">{pct(last.m30)}</dd>
          <dt>10-year Treasury</dt><dd data-testid="mt-t10">{pct(last.t10)}</dd>
          <dt>Spread <small>(30-year − 10-year, 4-week average)</small></dt><dd data-testid="mt-spread">{pct(last.spread4)}</dd>
          {last.target != null && <><dt>Your target rate</dt><dd className="hx-typed" data-testid="mt-target">{pct(last.target)}</dd></>}
          {last.needed != null && <><dt>10-year needed <small>(target − spread)</small></dt><dd data-testid="mt-needed">{pct(last.needed)}</dd></>}
          {last.needed != null && last.t10 != null && <><dt>10-year still has to fall</dt><dd data-testid="mt-gap">{last.t10 <= last.needed ? "already there" : `${(last.t10 - last.needed).toFixed(2)} points`}</dd></>}
          <dt>Fed funds <small>(context)</small></dt><dd data-testid="mt-ff">{pct(last.ff)}</dd>
        </dl>
        <p className="hx-dim" data-testid="mt-asof">Week of {dateLabel(last.date)}.{ageDays > 13 && !mk.demo ? ` That is ${ageDays} days old: check the weekly Apps Script run (Executions).` : ""}</p>
        <Seg testid="mt-range" value={range} onChange={setRange} options={RANGES} />
        <div className="hx-charts" style={{ marginTop: 10 }}>
          <MarketChart testid="mt-chart-rates" title="Rates" rows={shown} series={[
            ...(ready ? [{ key: "mine", label: "Your rate", color: C.mine }] : []),
            ...(shown.some((r) => r.target != null) ? [{ key: "target", label: "Target", color: C.target, dash: "5 4" }] : []),
            { key: "m30", label: "30-year average", color: C.m30 },
            { key: "t10", label: "10-year", color: C.t10 },
            { key: "ff", label: "Fed funds", color: C.ff },
          ]} />
          <MarketChart testid="mt-chart-needed" title="What the 10-year needs to do" rows={shown} series={[
            { key: "t10", label: "10-year", color: C.t10 },
            ...(shown.some((r) => r.needed != null) ? [{ key: "needed", label: "10-year needed", color: C.target, dash: "5 4" }] : []),
            { key: "spread", label: "Spread", color: C.spread },
          ]} />
        </div>
        <p className="hx-dim" data-testid="mt-caveat">The 30-year average is not your quote: your credit, how much you owe against the home's value, and points all move the rate you would be offered. The target follows your refinance numbers below (the break-even rate for refinancing in that month), so it drops as the sale date gets closer.</p>
      </>}
    </section>
  );
}
