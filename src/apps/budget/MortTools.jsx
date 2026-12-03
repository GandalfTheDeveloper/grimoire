// Mortgage what-ifs (round B5, spec 3.5): extra principal against a high-yield savings account, and the
// refinance break-even. Inputs are typed (white) and saved on the loan record when you leave the box; results
// follow while you type. Gold = money kept or saved, red = money paid (interest, costs).
import { fmt } from "./money.js";
import { monthLabel } from "./plan.js";
import { Seg } from "./ui.jsx";
import { NumBox } from "./RetInputs.jsx";
import { breakEvenRate, refiAt, whatIf, addM } from "./mortgage.js";

const $ = (x) => (typeof x === "number" && Number.isFinite(x) ? fmt(Math.round(x)) : "–");
const P = (x, d = 2) => (typeof x === "number" && Number.isFinite(x) ? `${(x * 100).toFixed(d)}%` : "–");
const months = (n) => (n === 1 ? "1 month" : `${n} months`);
const yrsMonths = (n) => { const y = Math.floor(n / 12), m = n % 12; return [y ? `${y} year${y === 1 ? "" : "s"}` : "", m ? months(m) : ""].filter(Boolean).join(" ") || "0 months"; };

export function ExtraWhatIf({ loan, data, sub, month }) {
  const w = data.whatif || {};
  const from = addM(month, 1);
  const r = whatIf(loan, from, Number(w.extra) || 0, { apy: w.apy || 0, tax: w.tax || 0 });
  return (
    <section className="hx-card" data-testid="mt-whatif">
      <div className="hx-card-head"><b>Extra principal: what if?</b></div>
      <div className="hx-boxes">
        <NumBox label="Extra a month" value={w.extra ?? null} optional testid="wi-extra" {...sub("whatif", "extra")} />
        <NumBox label="Savings APY" kind="pct" suffix="%" value={w.apy ?? null} optional testid="wi-apy" {...sub("whatif", "apy")} />
        <NumBox label="Tax on interest" kind="pct" suffix="%" hint="Your bracket" value={w.tax ?? null} optional testid="wi-tax" {...sub("whatif", "tax")} />
      </div>
      {!r && <p className="hx-dim">Type an extra amount a month to compare it with putting the same money in a high-yield savings account.</p>}
      {r && <>
        <dl className="hx-kv">
          <dt>Interest saved over the loan</dt><dd className="hx-gold" data-testid="wi-saved">{$(r.interestSaved)}</dd>
          <dt>Paid off</dt><dd data-testid="wi-payoff">{monthLabel(r.alt.payoff, true)} <small>instead of {monthLabel(r.base.payoff, true)} ({yrsMonths(r.monthsSooner)} sooner)</small></dd>
        </dl>
        <p className="hx-dim" style={{ marginTop: 10 }}>Same cash each month, from {monthLabel(from, true)} to {r.sale ? "the planned sale" : "the payoff without extra"} ({monthLabel(r.horizon, true)}):</p>
        <dl className="hx-kv hx-kv3" data-testid="wi-compare">
          <dt></dt><dd><small>Prepay</small></dd><dd><small>Savings account</small></dd>
          <dt>Still owed on the loan</dt><dd className="hx-red">{$(r.balancePrepay)}</dd><dd className="hx-red">{$(r.balanceSaving)}</dd>
          <dt>In savings</dt><dd className="hx-gold">{$(r.savingsPrepay)}</dd><dd className="hx-gold">{$(r.savingsValue)}</dd>
        </dl>
        <p className="hx-say strong" data-testid="wi-verdict">
          {Math.abs(r.advantage) < 1 ? "About the same either way." : r.advantage > 0 ? `Prepaying comes out ${$(r.advantage)} ahead.` : `The savings account comes out ${$(-r.advantage)} ahead.`}
          {r.matchApy != null && ` A savings account would need about ${P(r.matchApy)} APY (before tax) to match prepaying at your ${P(loan.rate, 3)} rate.`}
        </p>
        <p className="hx-dim">Savings stay easy to reach; prepaid principal only comes back when you sell or refinance.</p>
      </>}
    </section>
  );
}

export function Refinance({ loan, data, sub, setTarget, month }) {
  const f = data.refi || {};
  const refi = { closing: f.closing || 0, rate: f.rate, termMonths: f.termMonths || 360, roll: !!f.roll };
  const r = f.rate != null ? refiAt(loan, month, refi) : null;
  const be = breakEvenRate(loan, month, refi);
  const later = loan.saleDate ? breakEvenRate(loan, addM(month, 12), refi) : null;
  const tg = data.target || {};
  const yearsSub = sub("refi", "termMonths");
  return (
    <section className="hx-card" data-testid="mt-refi">
      <div className="hx-card-head"><b>Refinance break-even</b></div>
      <div className="hx-boxes">
        <NumBox label="Closing costs" value={f.closing ?? null} optional testid="rf-closing" {...sub("refi", "closing")} />
        <NumBox label="New rate" kind="pct" suffix="%" value={f.rate ?? null} optional testid="rf-rate" {...sub("refi", "rate")} />
        <NumBox label="New term (years)" kind="age" value={f.termMonths ? f.termMonths / 12 : 30} testid="rf-years" onDraft={(v) => yearsSub.onDraft(v == null ? null : v * 12)} onCommit={yearsSub.onCommit} />
      </div>
      <label className="hx-check"><input type="checkbox" data-testid="rf-roll" checked={!!f.roll} onChange={(e) => sub("refi", "roll").onDraft(e.target.checked, true)} /> Roll the closing costs into the new loan (instead of paying them in cash)</label>
      <p className="hx-dim">Refinancing at the end of {monthLabel(month)}, compared through {loan.saleDate ? `the planned sale (${monthLabel(loan.saleDate, true)})` : "the end of your current loan (no sale planned: set one under Edit loan)"}: payments made, plus what is still owed then, plus closing costs.</p>
      {r && (
        <dl className="hx-kv" data-testid="rf-result">
          <dt>Payment (P&amp;I)</dt><dd>{fmt(r.newPay)} <small>now {fmt(r.oldPay)}</small></dd>
          <dt>Monthly saving</dt><dd className={r.monthly >= 0 ? "hx-gold" : "hx-red"} data-testid="rf-monthly">{fmt(r.monthly)}</dd>
          <dt>Closing costs paid back after</dt><dd data-testid="rf-simple">{r.simpleMonths != null ? months(r.simpleMonths) : "never (no monthly saving)"}</dd>
          <dt>Net by {loan.saleDate ? "the sale" : "the end"} <small>({months(r.months)})</small></dt><dd className={r.net >= 0 ? "hx-gold" : "hx-red"} data-testid="rf-net">{r.net >= 0 ? `${$(r.net)} saved` : `${$(-r.net)} lost`}</dd>
        </dl>
      )}
      {!r && <p className="hx-dim">Type a new rate to see the comparison.</p>}
      <p className="hx-say strong" data-testid="rf-breakeven">
        {be == null ? "No rate pays for itself in that time with these closing costs." : `Break-even rate: ${P(be, 3)}. Any rate below it pays for itself by ${loan.saleDate ? "the sale" : "the end"}.`}
        {be != null && later != null && ` Refinancing a year from now it would be ${P(later, 3)} (less time to earn back the costs).`}
      </p>
      <div className="hx-field" style={{ marginTop: 10 }}>
        <span>Target rate on the market chart</span>
        <Seg testid="rf-target" value={tg.mode === "manual" ? "manual" : "auto"} onChange={(m) => setTarget({ ...tg, mode: m })} options={[["auto", "Break-even rate"], ["manual", "A rate I type"]]} />
      </div>
      {tg.mode === "manual" && <NumBox label="My target rate" kind="pct" suffix="%" value={tg.rate ?? null} optional testid="rf-mytarget" {...sub("target", "rate")} />}
    </section>
  );
}
