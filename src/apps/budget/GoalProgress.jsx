// Goals: savings tracker. Planned curve (white, it's a target) vs actual (gold, it's savings), with
// "ahead / behind by $X" for the latest month that has a number.
import { useMemo, useState } from "react";
import { put, remove } from "./store.js";
import { accountsOf, monthLabel, monthOf } from "./plan.js";
import { fmt, parseMoney, editText } from "./money.js";
import { Field, MonthInput, Seg, Sheet } from "./ui.jsx";
import { LineChart } from "./Chart.jsx";
import { goalIn, goalInId } from "./rivian.js";
import { manualAt, trackRows, trackSettings, trackStatus } from "./goalTrack.js";

export default function GoalProgress({ records, r }) {
  const gi = goalIn(records);
  const st = trackSettings(gi);
  const accounts = useMemo(() => accountsOf(records), [records]);
  const m = r.main;
  const rows = useMemo(() => trackRows(records, st, m.hysa.rate, m.goals.E8, r.v["M!F82"]), [records, st.source, st.accountId, st.start, st.baseline, m.hysa.rate, m.goals.E8, r.v]); // eslint-disable-line
  const status = trackStatus(rows);
  const [editing, setEditing] = useState(null); // month for a typed entry
  const [setup, setSetup] = useState(false);
  const today = monthOf();
  const acct = accounts.find((a) => a.id === st.accountId);
  const started = rows.length > 0 && rows[0].month <= today;

  return (
    <>
      <section className="hx-card" data-testid="gp-status">
        <div className="hx-card-head">
          <b>Rivian savings: plan vs actual</b>
          <button className="gr-btn" data-testid="gp-setup" onClick={() => setSetup(true)}>Set up</button>
        </div>
        <p className="hx-dim" data-testid="gp-source">
          {st.source === "account" ? (acct ? `Actual = ${acct.name}'s month-end balance${st.baseline ? ` minus ${fmt(st.baseline)} that was already there` : ""}.` : "Pick the account you save in (Set up).") : "Actual = the amounts you type each month."}
          {" "}Plan = {fmt(m.goals.E8)} a month at {Number.isFinite(m.hysa.rate) ? `${(m.hysa.rate * 100).toFixed(2)}%` : "–"} after tax, from {monthLabel(st.start)}.
        </p>
        {!rows.length && <p className="hx-dim">Fill in the Rivian tool's numbers first (import your seed file in settings).</p>}
        {rows.length > 0 && !started && <p className="hx-big" data-testid="gp-wait"><small>Starts {monthLabel(st.start)}. Nothing to compare yet.</small></p>}
        {status && (
          <p className="hx-big" data-testid="gp-word">
            <span className={status.word === "behind" ? "hx-typed" : "hx-gold"}>{status.word === "on plan" ? "On plan" : `${status.word === "ahead" ? "Ahead" : "Behind"} by ${fmt(Math.abs(status.diff))}`}</span>
            <small> in {monthLabel(status.month)}: {fmt(status.actual)} saved, plan {fmt(status.planned)}</small>
          </p>
        )}
        {started && !status && <p className="hx-dim" data-testid="gp-nodata">No actual numbers yet{st.source === "manual" ? ": tap a month below to type one." : " for this account."}</p>}
      </section>

      {rows.length > 0 && (
        <section className="hx-card">
          <LineChart testid="gp-chart" title="Planned vs actual" rows={rows.map((x) => ({ month: x.month, planned: x.planned, actual: x.actual }))}
            series={[{ key: "planned", label: "Planned", color: "var(--hx-white)" }, { key: "actual", label: "Actual", color: "var(--hx-gold)" }]} />
          <div className="hx-lines" data-testid="gp-rows">
            {rows.map((x) => {
              const future = x.month > today;
              const Tag = st.source === "manual" && !future ? "button" : "div";
              return (
                <Tag key={x.month} className="hx-line" data-testid={`gp-row-${x.month}`} onClick={Tag === "button" ? () => setEditing(x.month) : undefined}>
                  <span className="hx-line-main"><span className="hx-line-name">{monthLabel(x.month)}</span><small>plan {fmt(x.planned)}</small></span>
                  <span className="hx-line-amt">
                    <span className={x.actual === null ? "hx-dim" : st.source === "manual" ? "hx-typed" : "hx-gold"}>{x.actual === null ? (future ? "" : "no data") : fmt(x.actual)}</span>
                    {x.actual !== null && x.planned !== null && <small>{x.actual - x.planned >= 0 ? "+" : "−"}{fmt(Math.abs(x.actual - x.planned))}</small>}
                    {x.carried && <small>last balance carried forward</small>}
                  </span>
                </Tag>
              );
            })}
          </div>
        </section>
      )}

      {setup && <TrackSetup id={goalInId(records)} gi={gi} st={st} accounts={accounts} onClose={() => setSetup(false)} />}
      {editing && <EntryEditor records={records} month={editing} onClose={() => setEditing(null)} />}
    </>
  );
}

function TrackSetup({ id, gi, st, accounts, onClose }) {
  const [source, setSource] = useState(st.source);
  const [accountId, setAccountId] = useState(st.accountId || (accounts.find((a) => a.kind === "savings") || {}).id || "");
  const [start, setStart] = useState(st.start);
  const [baseline, setBaseline] = useState(st.baseline ? editText(st.baseline) : "");
  const [err, setErr] = useState("");
  const save = async () => {
    const b = baseline.trim() === "" ? 0 : parseMoney(baseline);
    if (b === null) return setErr("Already in the account: numbers only.");
    if (source === "account" && !accountId) return setErr("Pick an account.");
    await put(id, "goalin", { ...gi, tool: "rivian", track: { source, accountId: source === "account" ? accountId : "", start, baseline: source === "account" ? b : 0 } });
    onClose();
  };
  return (
    <Sheet title="Savings tracker" onClose={onClose} testid="gp-editor">
      <Field label="Actual comes from">
        <Seg testid="gp-src" value={source} onChange={setSource} options={[["account", "An account's balance"], ["manual", "Numbers I type"]]} />
      </Field>
      {source === "account" && (
        <>
          <Field label="Account" hint="Uses the month-end balances on the Balances tab (typed or from imports).">
            <select data-testid="gp-acct" value={accountId} onChange={(e) => setAccountId(e.target.value)}>
              <option value="">Pick one…</option>
              {accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
            </select>
          </Field>
          <Field label="Already in the account before you started (not Rivian money)" hint="Taken off the balance, so only the Rivian savings count. Leave empty for 0.">
            <input className="hx-typed" inputMode="decimal" data-testid="gp-baseline" value={baseline} onChange={(e) => setBaseline(e.target.value)} placeholder="0.00" />
          </Field>
        </>
      )}
      <Field label="First saving month" hint="The sheet saves from January 2027. The plan runs for the tool's months saving.">
        <MonthInput testid="gp-start" value={start} onChange={setStart} />
      </Field>
      {err && <p className="gr-fail" role="alert" data-testid="gp-error">{err}</p>}
      <div className="gr-actions" style={{ padding: "8px 0" }}>
        <button className="gr-btn primary" data-testid="gp-save" onClick={save}>Save</button>
        <button className="gr-btn" onClick={onClose}>Cancel</button>
      </div>
    </Sheet>
  );
}

function EntryEditor({ records, month, onClose }) {
  const cur = manualAt(records, month);
  const [text, setText] = useState(cur ? editText(cur.data.amount) : "");
  const [err, setErr] = useState("");
  const save = async () => {
    if (text.trim() === "") { if (cur) await remove(cur.id); return onClose(); }
    const amount = parseMoney(text);
    if (amount === null) return setErr("Numbers only.");
    await put(cur ? cur.id : null, "goalbal", { tool: "rivian", month, amount });
    onClose();
  };
  return (
    <Sheet title={`Rivian savings, end of ${monthLabel(month)}`} onClose={onClose} testid="gp-entry">
      <Field label="Saved so far" hint="The total set aside for the Rivian at the end of this month. Empty = no number for this month.">
        <input className="hx-typed" inputMode="decimal" data-testid="gp-amount" value={text} onChange={(e) => setText(e.target.value)} autoFocus />
      </Field>
      {err && <p className="gr-fail" role="alert">{err}</p>}
      <div className="gr-actions" style={{ padding: "8px 0" }}>
        <button className="gr-btn primary" data-testid="gp-entry-save" onClick={save}>Save</button>
        <button className="gr-btn" onClick={onClose}>Cancel</button>
      </div>
    </Sheet>
  );
}
