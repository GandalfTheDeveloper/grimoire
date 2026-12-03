// A line chart by date for the Mortgage market tracker (round B5). Percent on one axis only (every line is a
// rate or a gap between rates, all in percentage points), thin 2 px lines, a legend, dashes for the white
// "target" lines so no line depends on color alone, and a tap (or hover) readout for the week under your finger.
import { useState } from "react";

const W = 360, H = 200, PADL = 34, PADR = 8, PADT = 10, PADB = 22;
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export const dateLabel = (d) => `${MON[Number(d.slice(5, 7)) - 1]} ${Number(d.slice(8, 10))}, ${d.slice(0, 4)}`;
export const pct = (v, digits = 2) => (typeof v === "number" && Number.isFinite(v) ? `${v.toFixed(digits)}%` : "–");

function ticksFor(lo, hi) {
  if (hi - lo < 0.5) { lo -= 0.25; hi += 0.25; }
  const raw = (hi - lo) / 4;
  const step = [0.25, 0.5, 1, 2, 2.5, 5].find((s) => s >= raw) || 5;
  const out = [];
  for (let v = Math.floor(lo / step) * step; v <= hi + step * 0.001; v += step) out.push(Math.round(v * 100) / 100);
  if (out[out.length - 1] < hi) out.push(out[out.length - 1] + step);
  return out;
}

// rows: [{ date, <key>: number|null }]; series: [{ key, label, color, dash }]
export default function MarketChart({ title, rows, series, testid }) {
  const [sel, setSel] = useState(null);
  const vals = rows.flatMap((r) => series.map((s) => r[s.key]).filter((v) => typeof v === "number" && Number.isFinite(v)));
  if (!rows.length || !vals.length) return null;
  const ticks = ticksFor(Math.min(...vals, 0), Math.max(...vals));
  const t0 = ticks[0], t1 = ticks[ticks.length - 1];
  const n = rows.length;
  const x = (i) => PADL + (n === 1 ? (W - PADL - PADR) / 2 : (i / (n - 1)) * (W - PADL - PADR));
  const y = (v) => PADT + (1 - (v - t0) / (t1 - t0 || 1)) * (H - PADT - PADB);
  const pick = (e) => {
    const r = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - r.left) / Math.max(1, r.width)) * W;
    const i = Math.round(((px - PADL) / (W - PADL - PADR)) * (n - 1));
    if (i >= 0 && i < n) setSel(i);
  };
  // x labels: about five, at year starts when the range is long, otherwise spread evenly
  const span = (Date.parse(rows[n - 1].date) - Date.parse(rows[0].date)) / (365.25 * 86400000);
  const lab = [];
  const every = Math.max(1, Math.ceil(n / 5));
  rows.forEach((r, i) => {
    if (span > 3) { if (i > 0 && r.date.slice(0, 4) !== rows[i - 1].date.slice(0, 4) && Number(r.date.slice(0, 4)) % Math.max(1, Math.ceil(span / 5)) === 0) lab.push([i, r.date.slice(0, 4)]); }
    else if (i % every === 0) lab.push([i, `${MON[Number(r.date.slice(5, 7)) - 1]} '${r.date.slice(2, 4)}`]);
  });
  const s = sel != null ? rows[sel] : null;
  return (
    <figure className="hx-chart" data-testid={testid}>
      <figcaption>
        <span className="hx-chart-title">{title}</span>
        <span className="hx-legend">{series.map((x2) => <span key={x2.key}><i className={x2.dash ? "hx-dashkey" : ""} style={{ background: x2.dash ? "transparent" : x2.color, borderColor: x2.color }} />{x2.label}</span>)}</span>
      </figcaption>
      <div className="hx-readout" data-testid={testid ? `${testid}-readout` : undefined} aria-live="polite">
        {s ? <>
          <b>Week of {dateLabel(s.date)}</b>
          {series.map((x2) => <span key={x2.key}>{x2.label} {pct(s[x2.key])}</span>)}
        </> : <span className="hx-dim">Tap the chart to see a week's numbers</span>}
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={title} onClick={pick} onMouseMove={(e) => e.buttons === 0 && pick(e)}>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={PADL} x2={W - PADR} y1={y(t)} y2={y(t)} stroke="var(--line)" strokeWidth={t === 0 ? 1 : 0.5} />
            <text x={PADL - 4} y={y(t) + 3} textAnchor="end" fontSize="9" fill="var(--dim)">{t}%</text>
          </g>
        ))}
        {lab.map(([i, t]) => <text key={i} x={x(i)} y={H - 6} textAnchor="middle" fontSize="9" fill="var(--dim)">{t}</text>)}
        {sel != null && <line x1={x(sel)} x2={x(sel)} y1={PADT} y2={H - PADB} stroke="var(--ink)" strokeOpacity="0.3" strokeWidth="1" />}
        {series.map((sr) => {
          const segs = [];
          let cur = [];
          rows.forEach((r, i) => { const v = r[sr.key]; if (typeof v === "number" && Number.isFinite(v)) cur.push(`${x(i).toFixed(1)},${y(v).toFixed(1)}`); else if (cur.length) { segs.push(cur); cur = []; } });
          if (cur.length) segs.push(cur);
          return (
            <g key={sr.key}>
              {segs.map((sg, k) => <polyline key={k} points={sg.join(" ")} fill="none" stroke={sr.color} strokeWidth="2" strokeDasharray={sr.dash || undefined} strokeLinejoin="round" strokeLinecap="round" />)}
              {s && typeof s[sr.key] === "number" && <circle cx={x(sel)} cy={y(s[sr.key])} r="4" fill={sr.color} stroke="var(--card)" strokeWidth="2" />}
            </g>
          );
        })}
      </svg>
    </figure>
  );
}
