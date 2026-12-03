// Mortgage (round B5, spec 3.5): the loan, this month's payment and amortization, escrow history (effective-
// dated, so the Plan's mortgage line follows it), extra payments, the extra-principal what-if, the refinance
// break-even and the market tracker. Maths in mortgage.js. Colors: red = money paid (interest, escrow),
// gold = equity and money saved, white = typed values.
import { useMemo, useRef, useState } from "react";
import { Pencil, Plus } from "lucide-react";
import { put, putBatch } from "./store.js";
import { accountsOf, linesAt, monthLabel, monthOf } from "./plan.js";
import { fmt } from "./money.js";
import { MonthPicker } from "./ui.jsx";
import { LoanEditor, EscrowEditor, ExtraEditor, extraText } from "./MortEdit.jsx";
import { ExtraWhatIf, Refinance } from "./MortTools.jsx";
import Market from "./Market.jsx";
import { LOAN_ID, balanceAt, demoLoanRecords, escrowVersions, loanIssues, loanRecord, monthPayment, normalizeLoan, schedule, monthsDiff } from "./mortgage.js";

const $ = (x) => (typeof x === "number" && Number.isFinite(x) ? fmt(x, { forceCents: true }) : "–");
const P = (x) => (typeof x === "number" && Number.isFinite(x) ? `${Number((x * 100).toFixed(3))}%` : "–");

export default function Mortgage({ records, month, setMonth, demoOn }) {
  const rec = loanRecord(records);
  const [edit, setEdit] = useState(null); // "loan" | { escrow } | { extra }
  const [busy, setBusy] = useState(false);
  // draft = what is being typed in the what-if boxes; pending = saved but not back from the store yet (as in Retirement)
  const draft = useRef({});
  const pending = useRef(null);
  const [, redraw] = useState(0);
  const loanId = rec ? rec.id : LOAN_ID;
  if (rec && pending.current && JSON.stringify(pending.current) === JSON.stringify(rec.data)) pending.current = null;
  const saved = (rec && pending.current) || (rec ? rec.data : {});
  const data = { ...saved, ...draft.current };
  const commit = async (patch = {}) => {
    if (!rec) return;
    const next = { ...(pending.current || rec.data), ...draft.current, ...patch };
    draft.current = {};
    if (JSON.stringify(next) === JSON.stringify(rec.data)) { pending.current = null; redraw((x) => x + 1); return; }
    pending.current = next;
    redraw((x) => x + 1);
    await put(loanId, "loan", next);
  };
  // sub("refi", "rate") -> NumBox handlers that edit one field of a group
  const sub = (group, key) => ({
    onDraft: (v, now = false) => {
      draft.current = { ...draft.current, [group]: { ...(data[group] || {}), [key]: v } };
      redraw((x) => x + 1);
      if (now) commit();
    },
    onCommit: () => commit(),
  });
  const loan = useMemo(() => normalizeLoan(data), [JSON.stringify(data)]); // eslint-disable-line
  const issues = rec ? loanIssues(loan) : ["the loan"];
  const ready = !!rec && issues.length === 0;
  const sch = useMemo(() => (ready ? schedule(loan) : null), [ready, loan]);

  const addDemoLoan = async () => {
    setBusy(true);
    const mAcct = accountsOf(records).find((a) => a.kind === "mortgage");
    const line = linesAt(records, monthOf()).find((l) => /mortgage/i.test(l.name));
    await putBatch(demoLoanRecords(monthOf(), { accountId: mAcct ? mAcct.id : "", lineId: line ? line.lineId : "" }).filter((r) => !records.some((x) => x.id === r.id)).map((r) => ({ id: r.id, type: r.type, data: r.data })));
    setBusy(false);
  };

  if (!rec) {
    return (
      <div className="hx-page" data-testid="hx-mortgage">
        <section className="hx-card" data-testid="mt-empty">
          <b>No loan yet</b>
          <p className="hx-dim">Add your mortgage: original amount, rate, term and first payment. The Hoard then works out the balance every month (and fills it in on Balances), splits each payment into principal and interest, and can make your Plan's mortgage line follow the payment and escrow.</p>
          <div className="gr-actions" style={{ padding: "10px 0 0" }}>
            <button className="gr-btn primary" data-testid="mt-setup" onClick={() => setEdit("loan")}>Set up your loan</button>
            {demoOn && <button className="gr-btn" data-testid="mt-demo-loan" disabled={busy} onClick={addDemoLoan}>Use a made-up loan</button>}
          </div>
        </section>
        <Market loan={null} ready={false} />
        {edit === "loan" && <LoanEditor records={records} loanId={loanId} data={null} onClose={() => setEdit(null)} />}
      </div>
    );
  }

  const pay = ready ? monthPayment(records, loan, month, sch) : null;
  const bal = ready ? balanceAt(sch, loan, month) : null;
  const acct = accountsOf(records, { includeArchived: true }).find((a) => a.id === loan.accountId);
  const line = linesAt(records, month).find((l) => l.lineId === loan.lineId);
  const esc = escrowVersions(records).slice().reverse();
  const paidPrincipal = ready && bal != null ? loan.amount - bal : null;

  return (
    <div className="hx-page" data-testid="hx-mortgage">
      <MonthPicker month={month} onChange={setMonth} testid="mt-month" />

      <section className="hx-card" data-testid="mt-loan">
        <div className="hx-card-head"><b>Your loan</b><button className="gr-btn" data-testid="mt-edit" onClick={() => setEdit("loan")}><Pencil size={14} /> Edit loan</button></div>
        {!ready && <p className="hx-dim" data-testid="mt-missing">To work it out, fill in: {issues.join(", ")}.</p>}
        <dl className="hx-kv">
          <dt>Original amount</dt><dd className="hx-typed" data-testid="mt-amount">{$(loan.amount)}</dd>
          <dt>Rate</dt><dd className="hx-typed">{P(loan.rate)}</dd>
          <dt>Term</dt><dd className="hx-typed">{loan.termMonths ? `${Math.round((loan.termMonths / 12) * 100) / 100} years` : "–"}</dd>
          <dt>First payment</dt><dd className="hx-typed">{loan.start ? monthLabel(loan.start) : "–"}</dd>
          {sch && <><dt>Principal and interest</dt><dd data-testid="mt-pi">{$(sch.pay)} <small>a month</small></dd></>}
          {sch && <><dt>Paid off</dt><dd data-testid="mt-payoff">{monthLabel(sch.payoff)}{loan.extras.length ? <small> with your extra payments</small> : null}</dd></>}
          <dt>Planned sale</dt><dd className={loan.saleDate ? "hx-typed" : "hx-dim"}>{loan.saleDate ? monthLabel(loan.saleDate) : "none"}</dd>
          <dt>Balances account</dt><dd>{acct ? acct.name : <span className="hx-dim">not linked</span>}</dd>
          <dt>Plan line</dt><dd>{line ? `${line.name}${loan.followLine ? " (follows the loan)" : ""}` : <span className="hx-dim">none</span>}</dd>
        </dl>
      </section>

      {ready && (
        <section className="hx-card" data-testid="mt-month-card">
          <div className="hx-card-head"><b>{monthLabel(month)}</b></div>
          {month < loan.start ? <p className="hx-dim" data-testid="mt-before">Before the first payment ({monthLabel(loan.start)}).</p> : <>
            <div className="hx-tiles hx-tiles-tight">
              <div className="hx-tile"><span>Owed at month end</span><b className="hx-red" data-testid="mt-balance">{fmt(Math.round(bal))}</b><small>{bal === 0 ? "paid off" : `${Math.max(0, monthsDiff(month, sch.payoff))} payments left`}</small></div>
              <div className="hx-tile"><span>Principal</span><b className="hx-gold" data-testid="mt-principal">{pay && pay.row ? fmt(Math.round(pay.row.principal + pay.row.extra)) : "$0"}</b><small>{pay && pay.row && pay.row.extra ? `incl. ${fmt(pay.row.extra)} extra` : "becomes equity"}</small></div>
              <div className="hx-tile"><span>Interest</span><b className="hx-red" data-testid="mt-interest">{pay && pay.row ? fmt(Math.round(pay.row.interest)) : "$0"}</b><small>this month</small></div>
            </div>
            <dl className="hx-kv" style={{ marginTop: 12 }} data-testid="mt-breakdown">
              <dt>Principal and interest</dt><dd>{$(pay.pi)}</dd>
              <dt>Escrow <small>{pay.esc ? `(taxes ${fmt(pay.esc.taxes || 0)}, insurance ${fmt(pay.esc.insurance || 0)}${pay.esc.other ? `, other ${fmt(pay.esc.other)}` : ""})` : "(none entered)"}</small></dt><dd className="hx-red">{$(pay.escrow)}</dd>
              <dt><b>Payment</b></dt><dd data-testid="mt-total"><b>{$(pay.total)}</b></dd>
              {paidPrincipal != null && <><dt>Principal paid so far</dt><dd className="hx-gold">{fmt(Math.round(paidPrincipal))}</dd></>}
            </dl>
          </>}
        </section>
      )}

      <section className="hx-card" data-testid="mt-escrow">
        <div className="hx-card-head"><b>Escrow history</b></div>
        {esc.length === 0 && <p className="hx-dim">No escrow amounts yet. Add the monthly taxes and insurance from your escrow statement; add a new one each time it changes.</p>}
        <div className="hx-lines">
          {esc.map((v) => (
            <button key={v.id} className="hx-line" data-testid={`esc-${v.data.effective}`} onClick={() => setEdit({ escrow: v })}>
              <span className="hx-line-main"><span className="hx-line-name">From {monthLabel(v.data.effective)}</span><small>taxes {fmt(v.data.taxes || 0)} · insurance {fmt(v.data.insurance || 0)}{v.data.other ? ` · other ${fmt(v.data.other)}` : ""}</small></span>
              <span className="hx-line-amt"><span className="hx-typed">{fmt((Number(v.data.taxes) || 0) + (Number(v.data.insurance) || 0) + (Number(v.data.other) || 0))}</span><small>a month</small></span>
            </button>
          ))}
        </div>
        <button className="hx-add" data-testid="esc-add" onClick={() => setEdit({ escrow: {} })}><Plus size={14} /> Escrow changed</button>
      </section>

      <section className="hx-card" data-testid="mt-extras">
        <div className="hx-card-head"><b>Extra payments</b></div>
        {loan.extras.length === 0 && <p className="hx-dim">None. Add any extra principal you have paid or plan to pay; the schedule and the balance follow.</p>}
        <div className="hx-lines">
          {(Array.isArray(data.extras) ? data.extras : []).map((x) => (
            <button key={x.id || x.month} className="hx-line" data-testid={`extra-${x.month}`} onClick={() => setEdit({ extra: x })}>
              <span className="hx-line-main"><span className="hx-line-name hx-typed">{extraText(x)}</span></span>
            </button>
          ))}
        </div>
        <button className="hx-add" data-testid="extra-add" onClick={() => setEdit({ extra: {} })}><Plus size={14} /> Add an extra payment</button>
      </section>

      {ready && <ExtraWhatIf loan={loan} data={data} sub={sub} month={month} />}
      {ready && <Refinance loan={loan} data={data} sub={sub} month={month} setTarget={(t) => commit({ target: t })} />}
      <Market loan={loan} ready={ready} />

      {edit === "loan" && <LoanEditor records={records} loanId={loanId} data={rec.data} onClose={() => setEdit(null)} />}
      {edit && edit.escrow && <EscrowEditor version={edit.escrow.id ? edit.escrow : null} onClose={() => setEdit(null)} />}
      {edit && edit.extra && <ExtraEditor loanId={loanId} data={rec.data} extra={edit.extra.id ? edit.extra : null} onClose={() => setEdit(null)} />}
    </div>
  );
}
