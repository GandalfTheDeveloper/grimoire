// Mortgage what-ifs (round B5, spec 3.5): extra principal against a high-yield savings account, and the
// refinance (the rate you need). Inputs are typed (white) and saved on the loan record when you leave the box; results
// follow while you type. Gold = money kept or saved, red = money paid (interest, costs).
import { fmt } from "./money.js";
import { monthLabel } from "./plan.js";
import { useMemo } from "react";
import { MonthInput, Seg } from "./ui.jsx";
import { useMarket } from "./store.js";
import { NumBox } from "./RetInputs.jsx";
import { breakEvenRate, refiAt, whatIf, addM, monthsDiff, marketRows } from "./mortgage.js";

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

// Refinance (redesigned after Isaac's first look at 0.16.0): you give what the refinance costs and the date it has
// to pay for itself by; the card answers with the rate you need. Then type a quote (or it uses this week's
// 30-year average) to see the monthly saving, when it breaks even and what it saves by the date.
export function Refinance({ loan, data, sub, setTarget, month }) {
  const f = data.refi || {};
  const mk = useMarket();
  const by = f.by || loan.saleDate || "";
  const cost = Number(f.closing) || 0;
  const refi = { closing: cost, termMonths: f.termMonths || 360, roll: !!f.roll, by };
  const need = cost > 0 && by ? breakEvenRate(loan, month, refi) : null;
  const later = need != null && monthsDiff(addM(month, 12), by) > 0 ? breakEvenRate(loan, addM(month, 12), refi) : null;
  const avg = useMemo(() => { const rows = mk.demo || marketRows(mk.list); const l = rows[rows.length - 1]; return l && l.m30 != null ? l.m30 / 100 : null; }, [mk.demo, mk.list]);
  const quote = f.rate != null ? f.rate : avg;
  const r = cost > 0 && by && quote != null ? refiAt(loan, month, { ...refi, rate: quote }) : null;
  // The same refinance run on to the planned sale (0.16.2): what it saves between the refinance and selling,
  // whatever month it has to break even by. null without a planned sale after this month.
  const sale = loan.saleDate && monthsDiff(month, loan.saleDate) > 0 ? loan.saleDate : "";
  const saleText = sale ? monthLabel(sale, true) : "";
  const toSale = (rate) => (sale ? refiAt(loan, month, { ...refi, rate, by: sale }) : null);
  const needSale = need != null ? toSale(need) : null;
  const rSale = r ? toSale(quote) : null;
  // the rate you need, then a few steps below it (and the rate being checked), each worked out in full
  const ladder = need == null ? [] : [
    { key: "need", rate: need, note: " you need" },
    ...[0.0025, 0.005, 0.01].filter((d) => need - d > 0).map((d) => ({ key: `m${Math.round(d * 10000)}`, rate: need - d, note: ` −${(d * 100).toFixed(2)}` })),
    ...(quote != null && Math.abs(quote - need) > 0.00001 ? [{ key: "quote", rate: quote, note: f.rate != null ? " checked" : " 30-yr avg" }] : []),
  ].map((x) => ({ ...x, r: refiAt(loan, month, { ...refi, rate: x.rate }), s: toSale(x.rate) })).filter((x) => x.r).sort((a, b) => b.rate - a.rate);
  const tg = data.target || {};
  const yearsSub = sub("refi", "termMonths");
  const byText = by ? monthLabel(by, true) : "";
  return (
    <section className="hx-card" data-testid="mt-refi">
      <div className="hx-card-head"><b>Refinance: what rate do I need?</b></div>
      <div className="hx-boxes">
        <NumBox label="What the refinance costs" hint="Closing costs, points, fees" value={f.closing ?? null} optional testid="rf-closing" {...sub("refi", "closing")} />
        <NumBox label="New term (years)" kind="age" value={f.termMonths ? f.termMonths / 12 : 30} testid="rf-years" onDraft={(v) => yearsSub.onDraft(v == null ? null : v * 12)} onCommit={yearsSub.onCommit} />
      </div>
      <div className="hx-field">
        <span>Break even by</span>
        {by ? <MonthInput testid="rf-by" value={by} back={0} ahead={30} onChange={(v) => sub("refi", "by").onDraft(v, true)} />
          : <button type="button" className="gr-btn" data-testid="rf-by-pick" onClick={() => sub("refi", "by").onDraft(addM(month, 24), true)}>Pick a month</button>}
        <small className="hx-dim">{f.by ? (loan.saleDate && f.by !== loan.saleDate ? `Your planned sale is ${monthLabel(loan.saleDate, true)}.` : "") : loan.saleDate ? "Your planned sale (from Edit loan). Pick another month to change it here only." : "Pick the month you expect to sell or the latest month it has to pay off by."}</small>
      </div>
      <label className="hx-check"><input type="checkbox" data-testid="rf-roll" checked={!!f.roll} onChange={(e) => sub("refi", "roll").onDraft(e.target.checked, true)} /> Roll the costs into the new loan (instead of paying them in cash)</label>

      {!(cost > 0) && <p className="hx-say strong" data-testid="rf-breakeven">Type what the refinance would cost to see the rate you need.</p>}
      {cost > 0 && !by && <p className="hx-say strong" data-testid="rf-breakeven">Pick the month it has to break even by.</p>}
      {cost > 0 && by && (
        <p className="hx-say strong" data-testid="rf-breakeven">
          {need == null ? `No rate earns back ${fmt(cost)} by ${byText}: there is not enough time.` : <>You need <b data-testid="rf-need">{P(need, 3)}</b> or lower to earn back {fmt(cost)} by {byText} (refinancing at the end of {monthLabel(month)}).</>}
          {later != null && ` If you wait a year, you would need ${P(later, 3)} (less time to earn it back).`}
        </p>
      )}
      {cost > 0 && by && need != null && (
        sale ? (
          <p className="hx-say" data-testid="rf-salesave">
            At {P(need, 3)}, by the sale in {saleText} you would {needSale.net >= 0 ? "save" : "lose"} <b className={needSale.net >= 0 ? "hx-gold" : "hx-red"} data-testid="rf-need-sale">{$(Math.abs(needSale.net))}</b> ({months(needSale.months)} after refinancing, {fmt(needSale.monthly)} a month lower payment, costs included).
            {by >= sale && " Your break-even month is the sale itself, so this is about $0: pick an earlier break-even month to see what the refinance would leave you with."}
          </p>
        ) : <p className="hx-dim" data-testid="rf-salesave">Set a planned sale under <b>Edit loan</b> to see what a refinance saves by the time you sell.</p>
      )}

      {cost > 0 && by && need != null && (
        <div className="hx-gridwrap" style={{ marginTop: 10 }}>
          <table className="hx-grid hx-rftable" data-testid="rf-table">
            <thead><tr><th>Rate</th><th>Saves a month</th><th>Breaks even</th><th>{sale ? `Saved by the sale (${saleText})` : `By ${byText}`}</th></tr></thead>
            <tbody>
              {ladder.map((x) => (
                <tr key={x.key} data-testid={`rf-row-${x.key}`} className={x.key === "need" ? "hx-row-strong" : ""}>
                  <td className={x.key === "quote" && f.rate != null ? "hx-typed" : ""}>{P(x.rate, 3)}<small>{x.note}</small></td>
                  <td className={x.r.monthly >= 0 ? "hx-gold" : "hx-red"}>{fmt(x.r.monthly)}</td>
                  {(() => { const be = x.s && x.s.months > x.r.months ? x.s : x.r; const last = x.s || x.r; return <>
                    <td>{be.breakEvenMonths != null ? <>{months(be.breakEvenMonths)}<small>{monthLabel(be.breakEvenDate, true)}</small></> : <small>{sale ? "not by the sale" : "not by then"}</small>}</td>
                    <td className={last.net >= 0 ? "hx-gold" : "hx-red"} data-testid={`rf-cell-${x.key}`}>{last.net >= 0 ? `${$(last.net)} saved` : `${$(-last.net)} lost`}</td>
                  </>; })()}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {cost > 0 && by && <>
        <div className="hx-boxes" style={{ marginTop: 12 }}>
          <NumBox label="Check a rate" kind="pct" suffix="%" hint={f.rate == null && avg != null ? "Empty: this week's 30-year average" : "A quote you got"} value={f.rate ?? null} optional testid="rf-rate" {...sub("refi", "rate")} />
        </div>
        {r && (
          <dl className="hx-kv" data-testid="rf-result">
            <dt>At {P(quote, 3)}{f.rate == null ? <small> (30-year average, not a quote)</small> : null}</dt><dd></dd>
            <dt>New payment (P&amp;I)</dt><dd>{fmt(r.newPay)} <small>now {fmt(r.oldPay)}</small></dd>
            <dt>Saves a month</dt><dd className={r.monthly >= 0 ? "hx-gold" : "hx-red"} data-testid="rf-monthly">{fmt(r.monthly)}</dd>
            {(() => { const be = rSale && rSale.months > r.months ? rSale : r; return <><dt>Breaks even after</dt><dd data-testid="rf-months">{be.breakEvenMonths != null ? `${months(be.breakEvenMonths)} (${monthLabel(be.breakEvenDate, true)})` : `not by ${be === rSale ? "the sale" : byText}`}</dd></>; })()}
            <dt>By {byText} <small>({months(r.months)})</small></dt><dd className={r.net >= 0 ? "hx-gold" : "hx-red"} data-testid="rf-net">{r.net >= 0 ? `${$(r.net)} saved` : `${$(-r.net)} lost`}</dd>
            {rSale && rSale.months !== r.months && <><dt>By the sale, {saleText} <small>({months(rSale.months)})</small></dt><dd className={rSale.net >= 0 ? "hx-gold" : "hx-red"} data-testid="rf-net-sale">{rSale.net >= 0 ? `${$(rSale.net)} saved` : `${$(-rSale.net)} lost`}</dd></>}
          </dl>
        )}
        <p className="hx-dim">Saved = lower payments + the difference in what you still owe − the costs. A fresh {Math.round((f.termMonths || 360) / 12)}-year loan pays principal down more slowly, so part of a lower payment is not really a saving; this counts that, so the break-even month is when the interest you save adds up to the cost, which is not always costs ÷ monthly saving. At exactly the rate you need you are even ($0) on your break-even month; from then until the sale, the savings are yours, which is the "saved by the sale" figure.</p>
      </>}

      <div className="hx-field" style={{ marginTop: 10 }}>
        <span>Target rate on the market chart</span>
        <Seg testid="rf-target" value={tg.mode === "manual" ? "manual" : "auto"} onChange={(m) => setTarget({ ...tg, mode: m })} options={[["auto", "The rate I need"], ["manual", "A rate I type"]]} />
      </div>
      {tg.mode === "manual" && <NumBox label="My target rate" kind="pct" suffix="%" value={tg.rate ?? null} optional testid="rf-mytarget" {...sub("target", "rate")} />}
    </section>
  );
}
