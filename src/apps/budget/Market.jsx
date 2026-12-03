// Mortgage market tracker (round B5, spec 3.5). Public data only: the budget_market tab, filled weekly by the
// Apps Script from FRED. Two charts on one percent axis each:
//   1. Rates: your rate (flat), your target, the Freddie Mac 30-year average, the 10-year Treasury yield, Fed funds.
//   2. What the 10-year Treasury yield needs to do: the yield, the spread (30-year average − 10-year Treasury)
//      and the "10-year Treasury needed" line = target − spread (trailing 4-week average).
// Date window (0.16.1): chips 1–11 months, 1 year, 5 years, All (one scrolling row), and pinch / drag on either
// chart; both charts share the window. The chosen chip is remembered on this device; a zoom is not.
import { useEffect, useMemo, useRef, useState } from "react";
import { getItem, setItem } from "../../core/storage.js";
import MarketChart, { dateLabel, pct } from "./MarketChart.jsx";
import { RANGE_KEYS, marketRows, marketSeries, panWindow, windowFor, windowRows, zoomWindow } from "./mortgage.js";
import { useMarket } from "./store.js";

// Validated categorical colors on the dark card (dataviz validator: blue / magenta / green pass every check).
// White lines are the typed-value lines (your rate, your target): solid = yours, dashed = target or needed.
const C = { m30: "#338ced", t10: "#e24d8b", spread: "#0aac23", ff: "var(--dim)", mine: "var(--hx-white)", target: "var(--hx-white)" };
const chipLabel = (k) => (k === "all" ? "All" : k.toUpperCase());

function useWindow(base) {
  const [range, setRangeState] = useState(() => { const r = getItem("budget", "mkrange", "1y"); return RANGE_KEYS.includes(r) ? r : "1y"; });
  const [custom, setCustom] = useState(null); // { from, to } dates after a pinch or drag
  const n = base.length;
  const idx = (d) => { let lo = 0, hi = n - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (base[m].date < d) lo = m + 1; else hi = m; } return lo; };
  const win = !n ? [0, -1] : custom ? [idx(custom.from), idx(custom.to)] : windowFor(base, range);
  const setWin = ([s, e]) => setCustom({ from: base[s].date, to: base[e].date });
  return {
    range: custom ? null : range, win,
    setRange: (r) => { setRangeState(r); setCustom(null); setItem("budget", "mkrange", r); },
    reset: () => setCustom(null),
    zoom: (factor, center) => n > 1 && setWin(zoomWindow(win, n, factor, center)),
    pan: (delta) => n > 1 && setWin(panWindow(win, n, delta)),
    chosen: range,
  };
}

export default function Market({ loan, ready }) {
  const mk = useMarket();
  const base = useMemo(() => (mk.demo ? mk.demo : marketRows(mk.list)), [mk.demo, mk.list]);
  const series = useMemo(() => marketSeries(base, ready ? loan : null), [base, loan, ready]);
  const w = useWindow(series);
  const shown = useMemo(() => windowRows(series, w.win), [series, w.win[0], w.win[1]]); // eslint-disable-line
  const last = series[series.length - 1];
  const ageDays = last ? Math.floor((Date.now() - Date.parse(`${last.date}T12:00:00Z`)) / 86400000) : null;
  const chipsRef = useRef(null);
  useEffect(() => { // show the chosen chip in the scrolling row
    const el = chipsRef.current && chipsRef.current.querySelector("button.on");
    if (el && el.scrollIntoView) el.scrollIntoView({ block: "nearest", inline: "center" });
  }, [w.range, !!last]); // eslint-disable-line

  return (
    <section className="hx-card" data-testid="mt-market">
      <div className="hx-card-head"><b>Market tracker</b>{mk.demo && <span className="hx-badge">made-up market data</span>}</div>
      {!mk.loaded && <p className="hx-dim">Reading market data…</p>}
      {mk.loaded && !base.length && (
        <p className="hx-dim" data-testid="mt-nomarket">No market data on this device yet. The Apps Script fills the <b>budget_market</b> tab from FRED once a week (the setup steps run <b>grimMarketFetchNow</b> once, then <b>grimInstallMarketWeekly</b>); it then arrives here with the next sync.</p>
      )}
      {last && <>
        <dl className="hx-kv" data-testid="mt-latest">
          <dt>30-year mortgage average <small>(Freddie Mac weekly survey)</small></dt><dd data-testid="mt-m30">{pct(last.m30)}</dd>
          <dt>10-year Treasury yield <small>(US government 10-year bond)</small></dt><dd data-testid="mt-t10">{pct(last.t10)}</dd>
          <dt>Spread <small>(30-year average − 10-year Treasury, 4-week average)</small></dt><dd data-testid="mt-spread">{pct(last.spread4)}</dd>
          {last.target != null && <><dt>Your target rate</dt><dd className="hx-typed" data-testid="mt-target">{pct(last.target)}</dd></>}
          {last.needed != null && <><dt>10-year Treasury yield needed <small>(target − spread)</small></dt><dd data-testid="mt-needed">{pct(last.needed)}</dd></>}
          {last.needed != null && last.t10 != null && <><dt>10-year Treasury still has to fall</dt><dd data-testid="mt-gap">{last.t10 <= last.needed ? "already there" : `${(last.t10 - last.needed).toFixed(2)} points`}</dd></>}
          <dt>Fed funds rate <small>(the Fed's overnight rate, for context)</small></dt><dd data-testid="mt-ff">{pct(last.ff)}</dd>
        </dl>
        <p className="hx-dim" data-testid="mt-asof">Week of {dateLabel(last.date)}.{ageDays > 13 && !mk.demo ? ` That is ${ageDays} days old: check the weekly Apps Script run (Executions).` : ""}</p>
        {last.target == null && ready && <p className="hx-dim" data-testid="mt-notarget">No target line yet: type what a refinance would cost in the refinance card above (or type a target rate there).</p>}

        <div className="hx-chips" ref={chipsRef} data-testid="mt-range" role="group" aria-label="Date range">
          {RANGE_KEYS.map((k, i) => (
            <span key={k} style={{ display: "contents" }}>
              {i === 11 && <span className="hx-chip-gap" aria-hidden="true" />}
              <button type="button" className={w.range === k ? "on" : ""} data-testid={`mt-range-${k}`} aria-pressed={w.range === k} onClick={() => w.setRange(k)}>{chipLabel(k)}</button>
            </span>
          ))}
        </div>
        <div className="hx-window hx-dim" data-testid="mt-window">
          <span>{shown.length ? `${dateLabel(shown[0].date)} – ${dateLabel(shown[shown.length - 1].date)}` : ""}</span>
          {w.range == null && <button type="button" className="gr-btn" data-testid="mt-zoom-reset" onClick={w.reset}>Back to {chipLabel(w.chosen)}</button>}
        </div>

        <div className="hx-charts" style={{ marginTop: 6 }}>
          <MarketChart testid="mt-chart-rates" title="Rates" rows={shown} onZoom={w.zoom} onPan={w.pan} series={[
            ...(ready ? [{ key: "mine", label: "Your rate", color: C.mine }] : []),
            ...(shown.some((r) => r.target != null) ? [{ key: "target", label: "Target", color: C.target, dash: "5 4" }] : []),
            { key: "m30", label: "30-year mortgage avg", color: C.m30 },
            { key: "t10", label: "10-year Treasury", color: C.t10 },
            { key: "ff", label: "Fed funds", color: C.ff },
          ]} />
          <MarketChart testid="mt-chart-needed" title="What the 10-year Treasury yield needs to do" rows={shown} onZoom={w.zoom} onPan={w.pan}
            note="Mortgage rates follow the 10-year Treasury yield plus a gap, the spread. So for the 30-year average to reach your target, the 10-year Treasury has to fall to about target − spread (the dashed line)."
            series={[
              { key: "t10", label: "10-year Treasury yield", color: C.t10 },
              ...(shown.some((r) => r.needed != null) ? [{ key: "needed", label: "10-year Treasury needed", color: C.target, dash: "5 4" }] : []),
              { key: "spread", label: "Spread (30-yr avg − 10-yr)", color: C.spread },
            ]} />
        </div>
        <p className="hx-dim" data-testid="mt-spread-help"><b>The spread</b> is the gap between the 30-year mortgage average and the 10-year Treasury yield. Lenders price mortgages off the 10-year Treasury, then add this gap for their risk and costs (homeowners can refinance early, which investors charge for). It has mostly been about 1.5 to 3 points; when it narrows, mortgage rates fall even if the 10-year Treasury doesn't. The "needed" line uses the last 4 weeks' spread, so it moves when the spread moves.</p>
        <p className="hx-dim" data-testid="mt-caveat">The 30-year average is not your quote: your credit, how much you owe against the home's value, and points all move the rate you would be offered. The target follows your refinance card above (the rate you need to earn back the cost by your date), so it drops as that date gets closer.</p>
      </>}
    </section>
  );
}
