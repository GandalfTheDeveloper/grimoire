// Goals (round B3): the Rivian tool, a faithful port of two spreadsheet tabs made live, plus a savings
// tracker. Numbers come from the seed's goal record(s); edits are kept in one goalin record and win over
// the sheet's values. "Use my Plan's income" (off by default) feeds Current and Take home from the Plan.
import { useMemo, useState } from "react";
import { put } from "./store.js";
import { monthLabel, monthOf, planForMonth } from "./plan.js";
import { getItem, setItem } from "../../core/storage.js";
import { Field, Seg, Sheet } from "./ui.jsx";
import { goalInId, INPUT_BY_KEY, fillLabel, computeRivian, goalCells, goalIn, inputValues, showInput } from "./rivian.js";
import { sentences } from "./rivianText.js";
import RivianMath from "./RivianMath.jsx";
import RivianCost from "./RivianCost.jsx";
import GoalProgress from "./GoalProgress.jsx";

const VIEWS = [["math", "Rivian Math"], ["cost", "What did it cost you"], ["progress", "Progress"]];
const LINKED = ["M!C2", "M!C3"];

export default function Goals({ records }) {
  const [view, setViewState] = useState(() => { const x = getItem("budget", "goalview", "math"); return VIEWS.some(([k]) => k === x) ? x : "math"; });
  const setView = (x) => { setViewState(x); setItem("budget", "goalview", x); };
  const [editKey, setEditKey] = useState(null);
  const gi = goalIn(records);
  const cells = useMemo(() => goalCells(records), [records]);
  const thisMonth = monthOf();
  const planIncome = useMemo(() => planForMonth(records, thisMonth).income, [records, thisMonth]);
  const linked = gi.linkIncome && planIncome ? { "M!C2": planIncome.grossYear, "M!C3": planIncome.takeHomeYear } : null;
  const values = useMemo(() => inputValues(records, linked), [records, linked && linked["M!C2"], linked && linked["M!C3"]]); // eslint-disable-line
  const r = useMemo(() => computeRivian(values), [values]);
  const s = useMemo(() => sentences(r), [r]);
  const hasAny = Object.keys(cells).length > 0 || Object.keys(gi.values || {}).length > 0;
  const ctx = { r, s, edit: setEditKey, linkedKeys: linked ? LINKED : [] };

  const toggleLink = () => put(goalInId(records), "goalin", { ...gi, tool: "rivian", linkIncome: !gi.linkIncome });

  return (
    <div className="hx-page" data-testid="hx-goals">
      <Seg testid="goal-view" value={view} onChange={setView} options={VIEWS} />
      {!hasAny && (
        <section className="hx-card" data-testid="goal-empty">
          <b>No Rivian numbers yet</b>
          <p className="hx-dim">Import your seed file (gear, top right) to fill in every number from the spreadsheet, or tap any underlined “–” to type it. Demo mode has made-up numbers to try.</p>
        </section>
      )}
      {view !== "progress" && (
        <section className="hx-card" data-testid="goal-link">
          <label className="hx-check" style={{ marginBottom: 0 }}>
            <input type="checkbox" data-testid="goal-link-toggle" checked={!!gi.linkIncome} onChange={toggleLink} />
            <span>Use my Plan's income for Current and Take home after tax.{" "}
              {gi.linkIncome
                ? (planIncome ? `On: ${monthLabel(thisMonth)}'s Plan income is used, so those two numbers follow your raises.` : "On, but your Plan has no income yet, so the tool's own numbers are used.")
                : "Off: the tool uses its own numbers, as on the sheet."}
            </span>
          </label>
        </section>
      )}
      {view === "math" && <RivianMath ctx={ctx} />}
      {view === "cost" && <RivianCost ctx={ctx} cells={cells} />}
      {view === "progress" && <GoalProgress records={records} r={r} />}
      {editKey && <InputEditor records={records} v={r.v} k={editKey} cells={cells} linked={!!linked && LINKED.includes(editKey)} onClose={() => setEditKey(null)} />}
    </div>
  );
}

// Percent inputs are typed as percents (6.5) and kept as fractions (0.065).
const toText = (kind, x) => (typeof x !== "number" ? "" : kind === "pct" ? String(Number((x * 100).toFixed(4))) : String(Math.round(x * 100) / 100));
function fromText(kind, t) {
  const c = String(t).replace(/[$,%\s]/g, "");
  if (!/^-?(\d+\.?\d*|\.\d+)$/.test(c)) return null;
  const x = Number(c);
  if (kind === "int") return Number.isInteger(x) ? x : null;
  return kind === "pct" ? Math.round(x * 10000) / 1000000 : Math.round(x * 100) / 100;
}

function InputEditor({ records, v, k, cells, linked, onClose }) {
  const def = INPUT_BY_KEY[k] || { label: k, kind: "money" };
  const gi = goalIn(records);
  const edited = typeof (gi.values || {})[k] === "number";
  const sheet = cells[k] ? cells[k].value : null;
  const cur = edited ? gi.values[k] : sheet;
  const [text, setText] = useState(toText(def.kind, cur));
  const [err, setErr] = useState("");
  const write = (values) => put(goalInId(records), "goalin", { ...gi, tool: "rivian", values });
  const save = async () => {
    const x = fromText(def.kind, text);
    if (x === null) return setErr(def.kind === "int" ? "Whole numbers only." : "Numbers only.");
    const values = { ...(gi.values || {}) };
    if (sheet !== null && x === sheet) delete values[k]; else values[k] = x;
    await write(values);
    onClose();
  };
  const reset = async () => { const values = { ...(gi.values || {}) }; delete values[k]; await write(values); onClose(); };
  return (
    <Sheet title={fillLabel(def.label, v)} onClose={onClose} testid="gi-editor">
      {linked && <p className="hx-note-warn" data-testid="gi-linked">This number comes from your Plan while “Use my Plan's income” is on. What you type here is kept for when you turn it off.</p>}
      <Field label={def.kind === "pct" ? "Percent" : def.kind === "int" ? "Number" : "Amount"} hint={sheet !== null ? `On the sheet: ${showInput(def.kind, sheet)}${edited ? " (you changed it)" : ""}` : "Not on the sheet you imported."}>
        <input className="hx-typed" inputMode="decimal" data-testid="gi-input" value={text} onChange={(e) => setText(e.target.value)} autoFocus />
      </Field>
      {err && <p className="gr-fail" role="alert" data-testid="gi-error">{err}</p>}
      <div className="gr-actions" style={{ padding: "8px 0" }}>
        <button className="gr-btn primary" data-testid="gi-save" onClick={save}>Save</button>
        {edited && sheet !== null && <button className="gr-btn" data-testid="gi-reset" onClick={reset}>Back to the sheet's number</button>}
        <button className="gr-btn" onClick={onClose}>Cancel</button>
      </div>
    </Sheet>
  );
}
