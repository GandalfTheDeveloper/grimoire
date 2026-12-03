// Mortgage editors (round B5): the loan itself, an escrow version, an extra principal payment.
// Every number typed here is a white (typed) value. Rates are typed as percents (6.5 = 6.5%).
import { useState } from "react";
import { ACCOUNT_KINDS, accountsOf, linesAt, monthLabel, monthOf } from "./plan.js";
import { fmt, parseMoney, editText } from "./money.js";
import { Field, MonthInput, Sheet } from "./ui.jsx";
import { put, remove } from "./store.js";
import { escrowTotal } from "./mortgage.js";
import { fromText, toText } from "./RetInputs.jsx";

const Err = ({ text, id }) => (text ? <p className="gr-fail" role="alert" data-testid={id}>{text}</p> : null);
const Buttons = ({ onSave, onClose, onDelete, confirm, testid }) => (
  <div className="gr-actions" style={{ padding: "8px 0" }}>
    <button className="gr-btn primary" data-testid={`${testid}-save`} onClick={onSave}>Save</button>
    <button className="gr-btn" onClick={onClose}>Cancel</button>
    {onDelete && <button className="gr-btn hx-danger" data-testid={`${testid}-delete`} onClick={onDelete}>{confirm ? "Tap again to delete" : "Delete"}</button>}
  </div>
);

export function LoanEditor({ records, loanId, data, onClose }) {
  const d = data || {};
  const [amount, setAmount] = useState(editText(d.amount));
  const [rate, setRate] = useState(toText("pct", d.rate));
  const [years, setYears] = useState(d.termMonths ? String(Math.round((d.termMonths / 12) * 100) / 100) : "30");
  const [start, setStart] = useState(d.start || monthOf());
  const [accountId, setAccountId] = useState(d.accountId ?? (accountsOf(records).find((a) => a.kind === "mortgage") || {}).id ?? "");
  const [lineId, setLineId] = useState(d.lineId || "");
  const [follow, setFollow] = useState(d.followLine ?? true);
  const [hasSale, setHasSale] = useState(!!d.saleDate);
  const [sale, setSale] = useState(d.saleDate || monthOf());
  const [err, setErr] = useState("");
  const accounts = accountsOf(records);
  const lines = linesAt(records, monthOf()).filter((l) => l.cadence === "monthly");
  const save = async () => {
    const a = parseMoney(amount), r = fromText("pct", rate), y = Number(String(years).trim());
    if (!(a > 0)) return setErr("Original amount: a number above 0.");
    if (r.bad || r.empty || r.x < 0 || r.x > 0.3) return setErr("Rate: a percent, like 6.5.");
    if (!(y > 0 && y <= 50 && Number.isInteger(Math.round(y * 12 * 1000) / 1000))) return setErr("Term: years, like 30 or 15.");
    if (hasSale && sale <= start) return setErr("The planned sale has to be after the first payment.");
    await put(loanId, "loan", { ...d, amount: a, rate: r.x, termMonths: Math.round(y * 12), start, accountId, lineId, followLine: !!lineId && follow, saleDate: hasSale ? sale : "" });
    onClose();
  };
  return (
    <Sheet title="Your loan" onClose={onClose} testid="loan-editor">
      <Field label="Original amount"><input className="hx-typed" inputMode="decimal" data-testid="le-amount" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0" /></Field>
      <Field label="Interest rate (%)"><input className="hx-typed" inputMode="decimal" data-testid="le-rate" value={rate} onChange={(e) => setRate(e.target.value)} placeholder="6.5" /></Field>
      <Field label="Term (years)"><input className="hx-typed" inputMode="decimal" data-testid="le-years" value={years} onChange={(e) => setYears(e.target.value)} /></Field>
      <Field label="First payment" hint="The month of the first regular payment (the month before it is the closing month)."><MonthInput testid="le-start" value={start} onChange={setStart} back={40} ahead={1} /></Field>
      <Field label="Balance on the Balances tab" hint="This account's balance is worked out from the schedule each month, unless you type one on Update balances.">
        <select data-testid="le-account" value={accountId} onChange={(e) => setAccountId(e.target.value)}>
          <option value="">Not linked</option>
          {accounts.map((a) => <option key={a.id} value={a.id}>{a.name} · {(ACCOUNT_KINDS[a.kind] || ACCOUNT_KINDS.otherAsset).label}</option>)}
        </select>
      </Field>
      <Field label="Plan line for the payment">
        <select data-testid="le-line" value={lineId} onChange={(e) => setLineId(e.target.value)}>
          <option value="">None</option>
          {lines.map((l) => <option key={l.lineId} value={l.lineId}>{l.name}</option>)}
        </select>
      </Field>
      {lineId && <label className="hx-check"><input type="checkbox" data-testid="le-follow" checked={follow} onChange={(e) => setFollow(e.target.checked)} /> The Plan line's amount follows the loan (P&amp;I + escrow), so an escrow change updates the plan from the month it takes effect</label>}
      <label className="hx-check"><input type="checkbox" data-testid="le-hassale" checked={hasSale} onChange={(e) => setHasSale(e.target.checked)} /> I plan to sell (used by the refinance and extra-payment comparisons)</label>
      {hasSale && <Field label="Planned sale"><MonthInput testid="le-sale" value={sale} onChange={setSale} back={1} ahead={30} /></Field>}
      <Err text={err} id="le-error" />
      <Buttons testid="le" onSave={save} onClose={onClose} />
    </Sheet>
  );
}

export function EscrowEditor({ version, onClose }) {
  const v = version || {};
  const d = v.data || {};
  const [effective, setEffective] = useState(d.effective || monthOf());
  const [vals, setVals] = useState({ taxes: editText(d.taxes), insurance: editText(d.insurance), other: editText(d.other) });
  const [err, setErr] = useState("");
  const [confirm, setConfirm] = useState(false);
  const save = async () => {
    const out = {};
    for (const k of ["taxes", "insurance", "other"]) {
      const t = vals[k].trim();
      if (t === "") { out[k] = 0; continue; }
      const n = parseMoney(t);
      if (n === null || n < 0) return setErr("Numbers only (a month's amount).");
      out[k] = n;
    }
    await put(v.id || null, "escrow", { effective, ...out });
    onClose();
  };
  const del = async () => { if (!confirm) return setConfirm(true); await remove(v.id); onClose(); };
  const box = (k, label) => <Field label={label}><input className="hx-typed" inputMode="decimal" data-testid={`ee-${k}`} value={vals[k]} placeholder="0" onChange={(e) => setVals((x) => ({ ...x, [k]: e.target.value }))} /></Field>;
  return (
    <Sheet title={v.id ? "Escrow change" : "New escrow amount"} onClose={onClose} testid="escrow-editor">
      <p className="hx-dim">The monthly escrow part of the payment, from your lender's escrow statement. It applies from the month below until the next change, so past months keep the amount they had.</p>
      <Field label="Takes effect from"><MonthInput testid="ee-month" value={effective} onChange={setEffective} back={40} ahead={2} /></Field>
      {box("taxes", "Property taxes (a month)")}
      {box("insurance", "Home insurance (a month)")}
      {box("other", "Other, e.g. mortgage insurance (a month)")}
      <p className="hx-dim">Total: {fmt(escrowTotal(Object.fromEntries(Object.entries(vals).map(([k, t]) => [k, parseMoney(t) || 0]))))} a month</p>
      <Err text={err} id="ee-error" />
      <Buttons testid="ee" onSave={save} onClose={onClose} onDelete={v.id ? del : null} confirm={confirm} />
    </Sheet>
  );
}

export function ExtraEditor({ loanId, data, extra, onClose }) {
  const x = extra || {};
  const [month, setMonth] = useState(x.month || monthOf());
  const [amount, setAmount] = useState(editText(x.amount));
  const [monthly, setMonthly] = useState(!!x.monthly);
  const [err, setErr] = useState("");
  const list = Array.isArray(data.extras) ? data.extras : [];
  const save = async () => {
    const a = parseMoney(amount);
    if (!(a > 0)) return setErr("Amount: a number above 0.");
    const item = { id: x.id || `x${Date.now().toString(36)}`, month, amount: a, monthly };
    await put(loanId, "loan", { ...data, extras: x.id ? list.map((e) => (e.id === x.id ? item : e)) : [...list, item] });
    onClose();
  };
  const del = async () => { await put(loanId, "loan", { ...data, extras: list.filter((e) => e.id !== x.id) }); onClose(); };
  return (
    <Sheet title="Extra principal" onClose={onClose} testid="extra-editor">
      <p className="hx-dim">Money paid on top of the regular payment that goes straight to principal (already paid, or planned).</p>
      <Field label={monthly ? "Every month from" : "Month"}><MonthInput testid="xe-month" value={month} onChange={setMonth} back={40} ahead={10} /></Field>
      <Field label="Amount"><input className="hx-typed" inputMode="decimal" data-testid="xe-amount" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0" /></Field>
      <label className="hx-check"><input type="checkbox" data-testid="xe-monthly" checked={monthly} onChange={(e) => setMonthly(e.target.checked)} /> Every month from then on</label>
      <Err text={err} id="xe-error" />
      <Buttons testid="xe" onSave={save} onClose={onClose} onDelete={x.id ? del : null} confirm={false} />
    </Sheet>
  );
}

export const extraText = (x) => `${fmt(x.amount)} ${x.monthly ? `every month from ${monthLabel(x.month, true)}` : `in ${monthLabel(x.month, true)}`}`;
