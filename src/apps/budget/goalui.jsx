// Small pieces shared by the Goals screens.
import { INPUT_BY_KEY, C, T, P, showInput, fillLabel } from "./rivian.js";

const ok = (x) => typeof x === "number" && Number.isFinite(x);
const FMT = { C, T, P, int: (x) => (ok(x) ? Math.round(x).toLocaleString("en-US") : "–") };

// A value. With `input` it is a number you typed: white, underlined, tap to edit. Otherwise calculated.
// tone: blue (money in), red (spending / car cost), gold (saving) or none.
export function Val({ x, fmt = "C", input, tone, ctx, testid }) {
  if (input) {
    const def = INPUT_BY_KEY[input];
    const linked = ctx.linkedKeys.includes(input);
    return (
      <button className={`hx-gval hx-typed${linked ? " linked" : ""}`} data-testid={testid || `gv-${input}`} onClick={() => ctx.edit(input)}
        aria-label={`${def ? fillLabel(def.label, ctx.r.v) : input}: ${showInput(def ? def.kind : "money", x)}. Tap to change`}>
        {def && def.kind !== "money" ? showInput(def.kind, x) : (FMT[fmt] || C)(x)}
      </button>
    );
  }
  return <span className={`hx-gcalc${tone ? ` hx-${tone}` : ""}`} data-testid={testid}>{(FMT[fmt] || C)(x)}</span>;
}

// One sheet row: a label, then value + unit pairs (they wrap under each other on the phone).
export function Row({ label, items, testid }) {
  return (
    <div className="hx-grow" data-testid={testid}>
      <span className="hx-grow-label">{label}</span>
      <span className="hx-grow-items">
        {items.map((it, i) => (
          <span key={i} className="hx-grow-item">{it.node}{it.unit && <small>{it.unit}</small>}</span>
        ))}
      </span>
    </div>
  );
}

// A sentence the sheet generates (or a typed sentence). Numbers already filled in.
export const Say = ({ children, testid, strong }) => <p className={`hx-say${strong ? " strong" : ""}`} data-testid={testid}>{children}</p>;

// A table that scrolls sideways on the phone. head: [text], rows: [[node]]; first column is the label.
export function Grid({ head, rows, testid, caption }) {
  return (
    <div className="hx-gridwrap" data-testid={testid}>
      <table className="hx-grid">
        {caption && <caption>{caption}</caption>}
        <thead><tr>{head.map((h, i) => <th key={i} scope="col">{h}</th>)}</tr></thead>
        <tbody>{rows.map((r, i) => (
          <tr key={i}>{r.map((c, j) => (j === 0 ? <th key={j} scope="row">{c}</th> : <td key={j}>{c}</td>))}</tr>
        ))}</tbody>
      </table>
    </div>
  );
}
