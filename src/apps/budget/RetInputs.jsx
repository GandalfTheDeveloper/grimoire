// Retirement inputs (round B4). Every box is a typed value (white). Results update while you type (a draft
// held by the screen) and the scenario is saved when you leave the box.
import { useEffect, useState } from "react";
import { Plus } from "lucide-react";
import { accountsOf, monthLabel } from "./plan.js";
import { fmt } from "./money.js";
import { Field, Seg, Sheet } from "./ui.jsx";
import { TAXES, TAX_SHORT } from "./retire.js";

const $ = (x) => fmt(Math.round(x));
// kind: money | pct (typed as 6.5, kept as 0.065) | age (whole years)
export const toText = (kind, x) => (typeof x !== "number" || !Number.isFinite(x) ? "" : kind === "pct" ? String(Number((x * 100).toFixed(4))) : String(Math.round(x * 100) / 100));
export function fromText(kind, t) {
  const c = String(t).replace(/[$,%\s]/g, "");
  if (c === "") return { empty: true };
  if (!/^-?(\d+\.?\d*|\.\d+)$/.test(c)) return { bad: true };
  const x = Number(c);
  if (kind === "age") return Number.isInteger(x) && x >= 0 && x <= 120 ? { x } : { bad: true };
  if (kind === "pct") return { x: Math.round(x * 10000) / 1000000 };
  return { x: Math.round(x * 100) / 100 };
}

// One number box. onDraft(value) on every keystroke that parses; onCommit() when you leave it.
// Empty = null when allowed (`optional`), otherwise the box goes back to the saved value.
export function NumBox({ label, hint, kind = "money", value, onDraft, onCommit, optional, testid, suffix }) {
  const [text, setText] = useState(toText(kind, value));
  const [focus, setFocus] = useState(false);
  const [bad, setBad] = useState(false);
  useEffect(() => { if (!focus) setText(toText(kind, value)); }, [value, focus, kind]);
  const change = (t) => {
    setText(t);
    const p = fromText(kind, t);
    setBad(!!p.bad);
    if (p.empty) { if (optional) onDraft(null); } else if (!p.bad) onDraft(p.x);
  };
  const leave = () => { setFocus(false); setBad(false); onCommit(); };
  return (
    <Field label={label} hint={bad ? (kind === "age" ? "Whole years only." : "Numbers only.") : hint}>
      <span className="hx-numbox">
        <input className="hx-typed" inputMode="decimal" data-testid={testid} value={text} onFocus={() => setFocus(true)}
          onChange={(e) => change(e.target.value)} onBlur={leave} onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }} />
        {suffix && <small>{suffix}</small>}
      </span>
    </Field>
  );
}

const FIELDS = [
  ["About you", [
    ["ageNow", "Age now", "age", "years", true],
    ["retireAge", "Retire at", "age", "years", true],
    ["lifeAge", "Plan to last until", "age", "years", false, "Life expectancy. Money has to last until this age."],
  ]],
  ["Pay", [
    ["salary", "Gross pay a year (today)", "money", "", true, "Used for contributions set as % of pay and for the employer match."],
    ["raise", "Raises a year", "pct", "%", false, "Before inflation."],
  ]],
  ["Retirement income", [
    ["spend", "Spending a year in retirement", "money", "today's $", true, "In today's dollars, after tax: “live like $X a year now”."],
    ["ssAmount", "Social Security a year", "money", "today's $", false, "Your estimate from ssa.gov, in today's dollars. 0 to leave it out."],
    ["ssAge", "Social Security starts at", "age", "years", false],
  ]],
  ["Returns and inflation", [
    ["inflation", "Inflation", "pct", "%"],
    ["retPre", "Return before retiring", "pct", "%", false, "Yearly, before inflation."],
    ["retPost", "Return after retiring", "pct", "%", false, "Usually lower: a safer mix."],
    ["cashRet", "Cash / savings interest", "pct", "%"],
    ["spread", "Bands: returns ±", "pct", "points", false, "Conservative and optimistic lines use the returns minus and plus this."],
  ]],
  ["Taxes in retirement", [
    ["tradTax", "Tax on traditional withdrawals", "pct", "%", false, "Your effective rate (all tax ÷ income), not your top bracket."],
    ["cgTax", "Tax on brokerage gains", "pct", "%", false, "Long-term capital gains: 0%, 15% or 20%."],
  ]],
];

export function InputCards({ data, setDraft, commit, onEditAccount, onAddAccount, from, starts }) {
  return (
    <>
      {FIELDS.map(([title, fields]) => (
        <section className="hx-card" key={title} data-testid={`ri-card-${title.split(" ")[0].toLowerCase()}`}>
          <div className="hx-card-head"><b>{title}</b></div>
          <div className="hx-boxes">
            {fields.map(([k, label, kind, suffix, optional, hint]) => (
              <NumBox key={k} testid={`ri-${k}`} label={label} hint={hint} kind={kind} suffix={suffix} optional={optional}
                value={data[k]} onDraft={(x) => setDraft(k, x)} onCommit={commit} />
            ))}
          </div>
        </section>
      ))}
      <AccountsCard data={data} from={from} starts={starts} onEdit={onEditAccount} onAdd={onAddAccount} setDraft={setDraft} commit={commit} />
    </>
  );
}

const contribText = (a) => (a.contribMode === "pct" ? `${toText("pct", a.contrib)}% of pay` : `${$(a.contrib)} a year`);

function AccountsCard({ data, from, starts, onEdit, onAdd, setDraft, commit }) {
  const list = data.accounts || [];
  return (
    <section className="hx-card" data-testid="ri-accounts">
      <div className="hx-card-head"><b>Accounts</b></div>
      {!list.length && <p className="hx-dim">No accounts yet: the math uses one empty tax-free pot. Add your 401(k), IRA, brokerage, HSA.</p>}
      <div className="hx-lines">
        {list.map((a) => {
          const f = from[a.id];
          return (
            <button key={a.id} className="hx-line" data-testid={`ra-${a.name}`} onClick={() => onEdit(a.id)}>
              <span className="hx-line-main">
                <span className="hx-line-name">{a.name || "Unnamed"}</span>
                <small>{TAX_SHORT[a.tax]} · you put in {contribText(a)}{a.match ? ` · employer ${toText("pct", a.match)}% of pay` : ""}</small>
              </span>
              <span className="hx-line-amt">
                <span className={a.fromAccountId ? "" : "hx-typed"}>{$(starts && a.id in starts ? starts[a.id] : a.start)}</span>
                <small>{a.fromAccountId ? (f && !f.none ? `from Balances, ${monthLabel(f.month)}` : "from Balances: no balance yet") : "typed"}</small>
              </span>
            </button>
          );
        })}
      </div>
      <button className="hx-add" data-testid="ra-add" onClick={onAdd}><Plus size={16} /> Add account</button>
      {list.length > 1 && (
        <Field label="In Target mode, extra savings go to">
          <select data-testid="ri-extraTo" value={data.extraTo || list[0].id} onChange={(e) => { setDraft("extraTo", e.target.value); commit({ extraTo: e.target.value }); }}>
            {list.map((a) => <option key={a.id} value={a.id}>{a.name || "Unnamed"}</option>)}
          </select>
        </Field>
      )}
    </section>
  );
}

// Add or change one retirement account. Saved with the button (not live).
export function AccountEditor({ records, acct, onSave, onDelete, onClose }) {
  const bals = accountsOf(records).filter((a) => ["k401", "ira", "brokerage", "hsa", "savings", "checking", "otherAsset"].includes(a.kind));
  const [name, setName] = useState(acct.name || "");
  const [tax, setTax] = useState(acct.tax || "trad");
  const [src, setSrc] = useState(acct.fromAccountId ? "bal" : "typed");
  const [fromId, setFromId] = useState(acct.fromAccountId || "");
  const [start, setStart] = useState(toText("money", acct.start || 0));
  const [basis, setBasis] = useState(toText("pct", acct.basisPct ?? 1));
  const [mode, setMode] = useState(acct.contribMode || "amount");
  const [contrib, setContrib] = useState(toText(acct.contribMode === "pct" ? "pct" : "money", acct.contrib || 0));
  const [match, setMatch] = useState(toText("pct", acct.match || 0));
  const [err, setErr] = useState("");
  const [sure, setSure] = useState(false);
  const save = () => {
    const n = (kind, t) => { const p = fromText(kind, t); return p.empty ? 0 : p.bad ? null : p.x; };
    const st = src === "typed" ? n("money", start) : 0, bp = n("pct", basis), c = n(mode === "pct" ? "pct" : "money", contrib), m = n("pct", match);
    if ([st, bp, c, m].some((x) => x === null)) return setErr("Numbers only.");
    if (src === "bal" && !fromId) return setErr("Pick the Balances account, or type the balance.");
    onSave({ ...acct, name: name.trim() || TAX_SHORT[tax], tax, start: st, fromAccountId: src === "bal" ? fromId : "", basisPct: bp, contribMode: mode, contrib: c, match: m });
  };
  return (
    <Sheet title={acct.isNew ? "Add account" : "Account"} onClose={onClose} testid="ra-editor">
      <Field label="Name"><input data-testid="ra-name" value={name} onChange={(e) => setName(e.target.value)} /></Field>
      <Field label="Tax treatment">
        <select data-testid="ra-tax" value={tax} onChange={(e) => setTax(e.target.value)}>
          {Object.entries(TAXES).map(([k, t]) => <option key={k} value={k}>{t}</option>)}
        </select>
      </Field>
      <Field label="Balance today">
        <Seg testid="ra-src" value={src} onChange={setSrc} options={[["bal", "From Balances"], ["typed", "Type it"]]} />
      </Field>
      {src === "bal"
        ? <Field label="Balances account" hint="Uses its latest month-end balance, so the plan follows your monthly updates.">
            <select data-testid="ra-from" value={fromId} onChange={(e) => setFromId(e.target.value)}>
              <option value="">Pick one…</option>
              {bals.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
            </select>
          </Field>
        : <Field label="Amount"><input className="hx-typed" inputMode="decimal" data-testid="ra-start" value={start} onChange={(e) => setStart(e.target.value)} /></Field>}
      {tax === "taxable" && (
        <Field label="Of that, what you paid in (cost basis), %" hint="Only the rest (the gains) is taxed when you sell. 100% if you don't know yet.">
          <input className="hx-typed" inputMode="decimal" data-testid="ra-basis" value={basis} onChange={(e) => setBasis(e.target.value)} />
        </Field>
      )}
      <Field label="You put in">
        <Seg testid="ra-mode" value={mode} onChange={(m) => { setMode(m); setContrib("0"); }} options={[["amount", "$ a year"], ["pct", "% of pay"]]} />
      </Field>
      <Field label={mode === "pct" ? "Percent of gross pay" : "Dollars a year (today's dollars)"} hint={mode === "pct" ? "Grows with your raises." : "Keeps up with inflation, nothing more."}>
        <input className="hx-typed" inputMode="decimal" data-testid="ra-contrib" value={contrib} onChange={(e) => setContrib(e.target.value)} />
      </Field>
      <Field label="Employer adds, % of pay" hint="The match as a share of pay: “50% of the first 6%” = 3. Use a “new job” scenario to try a different one.">
        <input className="hx-typed" inputMode="decimal" data-testid="ra-match" value={match} onChange={(e) => setMatch(e.target.value)} />
      </Field>
      {err && <p className="gr-fail" role="alert" data-testid="ra-error">{err}</p>}
      <div className="gr-actions" style={{ padding: "8px 0" }}>
        <button className="gr-btn primary" data-testid="ra-save" onClick={save}>Save</button>
        <button className="gr-btn" onClick={onClose}>Cancel</button>
      </div>
      {!acct.isNew && <button className="gr-btn hx-danger" data-testid="ra-delete" onClick={() => (sure ? onDelete() : setSure(true))}>{sure ? "Tap again: remove from this scenario" : "Remove account from this scenario"}</button>}
    </Sheet>
  );
}
