// A line chart by date for the Mortgage market tracker (round B5). Percent on one axis only (every line is a
// rate or a gap between rates, all in percentage points), thin 2 px lines, a legend, dashes for the white
// "target" lines so no line depends on color alone, and a readout for the week under your finger.
// Gestures (0.16.1): pinch with two fingers to zoom the dates in or out, drag sideways to move back or forward
// in time, tap for a week's numbers. On a computer: drag to move, pinch on the trackpad (or Ctrl + scroll wheel)
// to zoom, hover for the readout. Vertical swipes still scroll the page. The parent owns the date window, so
// both charts move together.
import { useEffect, useRef, useState } from "react";

const W = 360, H = 200, PADL = 34, PADR = 8, PADT = 10, PADB = 22;
const PLOT = W - PADL - PADR;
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

// x labels: about five; years when the window is long, months otherwise, days when it is very short
function xLabels(rows) {
  const n = rows.length;
  const span = (Date.parse(rows[n - 1].date) - Date.parse(rows[0].date)) / (365.25 * 86400000);
  const lab = [];
  if (span > 3) {
    const every = Math.max(1, Math.ceil(span / 5));
    rows.forEach((r, i) => { if (i > 0 && r.date.slice(0, 4) !== rows[i - 1].date.slice(0, 4) && Number(r.date.slice(0, 4)) % every === 0) lab.push([i, r.date.slice(0, 4)]); });
    return lab;
  }
  const every = Math.max(1, Math.ceil(n / 5));
  rows.forEach((r, i) => {
    if (i % every !== 0) return;
    lab.push([i, span < 0.34 ? `${MON[Number(r.date.slice(5, 7)) - 1]} ${Number(r.date.slice(8, 10))}` : `${MON[Number(r.date.slice(5, 7)) - 1]} '${r.date.slice(2, 4)}`]);
  });
  return lab;
}

// rows: [{ date, <key>: number|null }]; series: [{ key, label, color, dash }]
// onZoom(factor, center 0…1) — factor < 1 = zoom in; onPan(delta in parts of the width, negative = back in time)
export default function MarketChart({ title, note, rows, series, testid, onZoom, onPan }) {
  const [sel, setSel] = useState(null);
  const svgRef = useRef(null);
  const g = useRef({ pts: new Map(), moved: false, lastDist: 0, lastX: 0 });
  const n = rows.length;
  useEffect(() => { setSel(null); }, [rows[0] && rows[0].date, n]); // eslint-disable-line

  // trackpad pinch (the browser sends it as Ctrl + wheel) and Ctrl + scroll wheel zoom; a plain wheel scrolls the page
  useEffect(() => {
    const el = svgRef.current;
    if (!el || !onZoom) return undefined;
    const wheel = (e) => {
      if (!e.ctrlKey) return;
      e.preventDefault();
      onZoom(Math.exp(Math.max(-0.5, Math.min(0.5, e.deltaY * 0.01))), fracOf(e.clientX));
    };
    el.addEventListener("wheel", wheel, { passive: false });
    return () => el.removeEventListener("wheel", wheel);
  });

  const vals = rows.flatMap((r) => series.map((s) => r[s.key]).filter((v) => typeof v === "number" && Number.isFinite(v)));
  if (!n || !vals.length) return null;
  const ticks = ticksFor(Math.min(...vals, 0), Math.max(...vals));
  const t0 = ticks[0], t1 = ticks[ticks.length - 1];
  const x = (i) => PADL + (n === 1 ? PLOT / 2 : (i / (n - 1)) * PLOT);
  const y = (v) => PADT + (1 - (v - t0) / (t1 - t0 || 1)) * (H - PADT - PADB);
  function fracOf(clientX) {
    const r = svgRef.current ? svgRef.current.getBoundingClientRect() : { left: 0, width: W };
    const px = ((clientX - r.left) / Math.max(1, r.width)) * W;
    return Math.max(0, Math.min(1, (px - PADL) / PLOT));
  }
  const pickAt = (clientX) => { const i = Math.round(fracOf(clientX) * (n - 1)); if (i >= 0 && i < n) setSel(i); };
  const widthPx = () => { const r = svgRef.current ? svgRef.current.getBoundingClientRect() : { width: W }; return Math.max(1, (r.width * PLOT) / W); };

  const down = (e) => {
    const st = g.current;
    if (e.pointerType === "mouse" && e.button !== 0) return;
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* not supported */ }
    st.pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    st.moved = false;
    st.startX = e.clientX;
    st.lastX = e.clientX;
    if (st.pts.size === 2) { const [a, b] = [...st.pts.values()]; st.lastDist = Math.hypot(a.x - b.x, a.y - b.y); }
  };
  const move = (e) => {
    const st = g.current;
    if (!st.pts.has(e.pointerId)) { if (e.pointerType === "mouse") pickAt(e.clientX); return; } // hover readout
    st.pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (st.pts.size >= 2 && onZoom) {
      const [a, b] = [...st.pts.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      if (st.lastDist > 10 && d > 10 && Math.abs(d - st.lastDist) > 2) { onZoom(st.lastDist / d, fracOf((a.x + b.x) / 2)); st.lastDist = d; }
      st.moved = true;
      return;
    }
    if (Math.abs(e.clientX - st.startX) > 6) st.moved = true;
    if (st.moved && onPan) { const dx = e.clientX - st.lastX; if (Math.abs(dx) >= 1) { onPan(-dx / widthPx()); st.lastX = e.clientX; } }
  };
  const up = (e) => {
    const st = g.current;
    const wasTap = st.pts.size === 1 && !st.moved;
    st.pts.delete(e.pointerId);
    if (st.pts.size === 1) { const [p] = [...st.pts.values()]; st.lastX = p.x; st.startX = p.x; } // a pinch ended: keep moving with the other finger
    if (wasTap) pickAt(e.clientX);
  };

  const lab = xLabels(rows);
  const s = sel != null && sel < n ? rows[sel] : null;
  return (
    <figure className="hx-chart" data-testid={testid}>
      <figcaption>
        <span className="hx-chart-title">{title}</span>
        <span className="hx-legend">{series.map((x2) => <span key={x2.key}><i className={x2.dash ? "hx-dashkey" : ""} style={{ background: x2.dash ? "transparent" : x2.color, borderColor: x2.color }} />{x2.label}</span>)}</span>
      </figcaption>
      {note && <p className="hx-dim hx-chart-note">{note}</p>}
      <div className="hx-readout" data-testid={testid ? `${testid}-readout` : undefined} aria-live="polite">
        {s ? <>
          <b>Week of {dateLabel(s.date)}</b>
          {series.map((x2) => <span key={x2.key}>{x2.label} {pct(s[x2.key])}</span>)}
        </> : <span className="hx-dim">Tap for a week's numbers · pinch to zoom · drag to move</span>}
      </div>
      <svg ref={svgRef} className="hx-zoomable" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={title}
        onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
        onClick={(e) => { if (!window.PointerEvent) pickAt(e.clientX); }}>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={PADL} x2={W - PADR} y1={y(t)} y2={y(t)} stroke="var(--line)" strokeWidth={t === 0 ? 1 : 0.5} />
            <text x={PADL - 4} y={y(t) + 3} textAnchor="end" fontSize="9" fill="var(--dim)">{t}%</text>
          </g>
        ))}
        {lab.map(([i, t]) => <text key={i} x={x(i)} y={H - 6} textAnchor="middle" fontSize="9" fill="var(--dim)">{t}</text>)}
        {s && <line x1={x(sel)} x2={x(sel)} y1={PADT} y2={H - PADB} stroke="var(--ink)" strokeOpacity="0.3" strokeWidth="1" />}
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
