// Retirement (round B4): FIRE calculator with saved scenarios and one pinned "Current plan" (opened by
// default). Math in retire.js (today's dollars, shown both ways). Colors: gold = savings, red = spending and
// tax, blue = money in (Social Security), white = typed.
import { useMemo, useRef, useState } from "react";
import { Star, Copy, Pencil, Plus, Trash2 } from "lucide-react";
import { put, remove } from "./store.js";
import { newId } from "../../core/data.js";
import { getItem, setItem } from "../../core/storage.js";
import { fmt } from "./money.js";
import { Field, Seg, Sheet } from "./ui.jsx";
import { LineChart } from "./Chart.jsx";
import { Grid } from "./goalui.jsx";
import { contribNow, earliestAge, nominalAt, problems, project, solveTarget, yearAt, UNLOCK_AGE } from "./retire.js";
import { newScenario, pinnedId, pinRecordId, resolved, scenariosOf } from "./retscen.js";
import { AccountEditor, InputCards } from "./RetInputs.jsx";

const $ = (x) => (typeof x === "number" && Number.isFinite(x) ? fmt(Math.round(x)) : "–");
const MODES = [["project", "Project"], ["target", "Target"], ["earliest", "Earliest age"]];

export default function Retirement({ records, demoOn }) {
  const scens = scenariosOf(records);
  const pin = pinnedId(records);
  const [selId, setSelId] = useState(null); // the pinned Current plan opens by default
  const cur = scens.find((x) => x.id === selId) || scens.find((x) => x.id === pin) || scens[0] || null;
  const [mode, setModeState] = useState(() => { const m = getItem("budget", "retmode", "project"); return MODES.some(([k]) => k === m) ? m : "project"; });
  const setMode = (m) => { setModeState(m); setItem("budget", "retmode", m); };
  const [busy, setBusy] = useState(false);

  const start = async () => {
    setBusy(true);
    const rec = await put(null, "retscen", newScenario(records, "My plan", newId));
    if (!pin) await put(pinRecordId(records), "retpin", { scenarioId: rec.id });
    setSelId(rec.id);
    setBusy(false);
  };

  if (!cur) {
    return (
      <div className="hx-page" data-testid="hx-retire">
        <section className="hx-card" data-testid="ret-empty">
          <b>No retirement scenarios yet</b>
          <p className="hx-dim">A scenario is one set of assumptions: ages, pay, spending, returns and accounts. Start one, play with it, save copies to compare, and pin one as your Current plan.
            {" "}It starts with your investment accounts from Balances and this month's pay from your Plan.</p>
          <div className="gr-actions" style={{ padding: "10px 0 0" }}>
            <button className="gr-btn primary" data-testid="ret-start" disabled={busy} onClick={start}>Start a scenario</button>
          </div>
        </section>
      </div>
    );
  }
  return <Scenario key={cur.id} records={records} scens={scens} cur={cur} pin={pin} setSelId={setSelId} mode={mode} setMode={setMode} demoOn={demoOn} />;
}

function Scenario({ records, scens, cur, pin, setSelId, mode, setMode }) {
  // draft = what is being typed (results follow it live); pending = saved but not yet back from the store,
  // so a second box left quickly after the first builds on it instead of on the older record.
  const draft = useRef({});
  const pending = useRef(null);
  const [, redraw] = useState(0);
  const [acctEdit, setAcctEdit] = useState(null);
  const [sheet, setSheet] = useState(null); // "rename" | "delete"
  if (pending.current && JSON.stringify(pending.current) === JSON.stringify(cur.data)) pending.current = null;
  const saved = pending.current || cur.data;
  const data = { ...saved, ...draft.current };
  const setDraft = (k, v) => { draft.current = { ...draft.current, [k]: v }; redraw((x) => x + 1); };
  const commit = async (patch = {}) => {
    const next = { ...(pending.current || cur.data), ...draft.current, ...patch };
    draft.current = {};
    if (JSON.stringify(next) === JSON.stringify(cur.data)) { pending.current = null; redraw((x) => x + 1); return; }
    pending.current = next;
    redraw((x) => x + 1);
    await put(cur.id, "retscen", next);
  };
  const { s, from } = useMemo(() => resolved(records, data), [records, JSON.stringify(data)]); // eslint-disable-line
  const issues = problems(s);
  const ready = issues.length === 0;
  const isPinned = cur.id === pin;

  const pinIt = () => put(pinRecordId(records), "retpin", { scenarioId: cur.id });
  const duplicate = async () => { const rec = await put(null, "retscen", { ...data, name: `${data.name || "Scenario"} copy` }); setSelId(rec.id); };
  const fresh = async () => { const rec = await put(null, "retscen", newScenario(records, `Scenario ${scens.length + 1}`, newId)); setSelId(rec.id); };
  const saveAccount = async (a) => {
    const { isNew, ...clean } = a;
    const list = isNew ? [...(data.accounts || []), clean] : (data.accounts || []).map((x) => (x.id === a.id ? clean : x));
    await commit({ accounts: list, extraTo: data.extraTo || clean.id });
    setAcctEdit(null);
  };
  const delAccount = async (id) => {
    const list = (data.accounts || []).filter((x) => x.id !== id);
    await commit({ accounts: list, extraTo: data.extraTo === id ? (list[0] ? list[0].id : "") : data.extraTo });
    setAcctEdit(null);
  };

  return (
    <div className="hx-page" data-testid="hx-retire">
      <section className="hx-card" data-testid="ret-bar">
        <div className="hx-retbar">
          <select className="hx-select" aria-label="Scenario" data-testid="ret-select" value={cur.id} onChange={(e) => setSelId(e.target.value)}>
            {scens.map((x) => <option key={x.id} value={x.id}>{x.data.name || "Unnamed"}{x.id === pin ? " (Current plan)" : ""}</option>)}
          </select>
          {isPinned
            ? <span className="hx-badge hx-pin" data-testid="ret-pinned"><Star size={12} /> Current plan</span>
            : <button className="gr-btn" data-testid="ret-pin" onClick={pinIt}><Star size={14} /> Make this my Current plan</button>}
        </div>
        <div className="hx-retactions">
          <button className="gr-btn" data-testid="ret-rename" onClick={() => setSheet("rename")}><Pencil size={14} /> Rename</button>
          <button className="gr-btn" data-testid="ret-dup" onClick={duplicate}><Copy size={14} /> Duplicate</button>
          <button className="gr-btn" data-testid="ret-new" onClick={fresh}><Plus size={14} /> New</button>
          <button className="gr-btn" data-testid="ret-delete" onClick={() => setSheet("delete")}><Trash2 size={14} /> Delete</button>
        </div>
      </section>

      <Seg testid="ret-mode" value={mode} onChange={setMode} options={MODES} />

      {!ready
        ? <section className="hx-card" data-testid="ret-missing"><b>To work this out, fill in:</b><p className="hx-dim">{issues.join(", ")}.</p></section>
        : <Results s={s} mode={mode} />}

      <InputCards data={data} setDraft={setDraft} commit={commit} from={from} starts={Object.fromEntries(s.accounts.map((a) => [a.id, a.start]))}
        onEditAccount={(id) => setAcctEdit((data.accounts || []).find((a) => a.id === id))}
        onAddAccount={() => setAcctEdit({ id: newId(), name: "", tax: "trad", start: 0, fromAccountId: "", basisPct: 1, contribMode: "amount", contrib: 0, match: 0, isNew: true })} />

      {acctEdit && <AccountEditor records={records} acct={acctEdit} onSave={saveAccount} onDelete={() => delAccount(acctEdit.id)} onClose={() => setAcctEdit(null)} />}
      {sheet === "rename" && <RenameSheet name={data.name || ""} onSave={async (name) => { await commit({ name }); setSheet(null); }} onClose={() => setSheet(null)} />}
      {sheet === "delete" && (
        <Sheet title="Delete scenario" onClose={() => setSheet(null)} testid="ret-del-sheet">
          <p>Delete “{data.name || "Unnamed"}”?{isPinned ? " It is your Current plan: no scenario will be pinned until you pick another." : ""}</p>
          <div className="gr-actions" style={{ padding: "8px 0" }}>
            <button className="gr-btn hx-danger" data-testid="ret-del-yes" onClick={async () => { setSheet(null); await remove(cur.id); setSelId(null); }}>Delete</button>
            <button className="gr-btn" onClick={() => setSheet(null)}>Cancel</button>
          </div>
        </Sheet>
      )}
    </div>
  );
}

function RenameSheet({ name, onSave, onClose }) {
  const [t, setT] = useState(name);
  return (
    <Sheet title="Rename scenario" onClose={onClose} testid="ret-ren-sheet">
      <Field label="Name"><input data-testid="ret-ren-input" value={t} onChange={(e) => setT(e.target.value)} autoFocus /></Field>
      <div className="gr-actions" style={{ padding: "8px 0" }}>
        <button className="gr-btn primary" data-testid="ret-ren-save" onClick={() => onSave(t.trim() || "Unnamed")}>Save</button>
        <button className="gr-btn" onClick={onClose}>Cancel</button>
      </div>
    </Sheet>
  );
}

// ---------- results ----------
function Results({ s, mode }) {
  const out = useMemo(() => {
    if (mode === "earliest") {
      const e = { mid: earliestAge(s), low: earliestAge(s, { bump: -s.spread }), high: earliestAge(s, { bump: s.spread }) };
      const age = e.mid ? e.mid.age : null;
      const at = age !== null ? { ...s, retireAge: age } : s;
      return { e, at, bands: project(at) };
    }
    const bands = project(s);
    if (mode === "target") return { at: s, bands, t: { mid: solveTarget(s), low: solveTarget(s, { bump: -s.spread }), high: solveTarget(s, { bump: s.spread }) } };
    return { at: s, bands };
  }, [s, mode]);
  const { at, bands } = out;
  const A = at.retireAge;
  const now = contribNow(s);
  return (
    <>
      <section className="hx-card" data-testid="ret-result">
        {mode === "project" && <Project s={s} b={bands} now={now} />}
        {mode === "target" && <Target s={s} t={out.t} />}
        {mode === "earliest" && <Earliest s={s} e={out.e} />}
      </section>
      <section className="hx-card">
        <LineChart testid="ret-chart" title={`Total saved by age, today's dollars (retiring at ${A})`} hint="Tap an age to see its numbers"
          label={(r, short) => (short ? String(r.x) : `Age ${r.x} (${yearAt(s, r.x)})`)}
          rows={bands.mid.rows.map((r, i) => ({ x: r.age, low: Math.round(bands.low.rows[i].start), mid: Math.round(r.start), high: Math.round(bands.high.rows[i].start) }))}
          series={[{ key: "low", label: "Conservative", color: "var(--dim)" }, { key: "mid", label: "Expected", color: "var(--hx-gold)" }, { key: "high", label: "Optimistic", color: "var(--sub)" }]} />
        <p className="hx-dim">Returns {pct(s.retPre - s.spread)} / {pct(s.retPre)} / {pct(s.retPre + s.spread)} before retiring and {pct(s.retPost - s.spread)} / {pct(s.retPost)} / {pct(s.retPost + s.spread)} after, inflation {pct(s.inflation)}. A line that drops below $0 means the money ran out.</p>
      </section>
      <EarlyAccess s={at} run={bands.mid} />
      <YearTable s={at} run={bands.mid} />
    </>
  );
}
const pct = (x) => `${Number((x * 100).toFixed(2))}%`;
const both = (s, age, x) => <small> = {$(nominalAt(s, age, x))} in {yearAt(s, age)} dollars</small>;
const month = (x) => $(x / 12);

function Lasts({ s, run, testid }) {
  return run.lasts
    ? <span data-testid={testid}>Lasts until {s.lifeAge}, with {$(run.end)} left (today's dollars).</span>
    : <span data-testid={testid}>Runs out at {run.runsOut} ({yearAt(s, run.runsOut)}), {s.lifeAge - run.runsOut} years short.</span>;
}

function Project({ s, b, now }) {
  const A = s.retireAge;
  return (
    <>
      <div className="hx-card-head"><b>At {A}, with what you put in now</b></div>
      <p className="hx-big hx-gold" data-testid="ret-egg">{$(b.mid.atRetire)}<small> today's dollars</small></p>
      <p className="hx-dim" data-testid="ret-egg-nominal">{both(s, A, b.mid.atRetire)}</p>
      <p className="hx-dim" data-testid="ret-egg-bands">Conservative {$(b.low.atRetire)} · Optimistic {$(b.high.atRetire)}</p>
      <dl className="hx-kv" style={{ marginTop: 10 }}>
        <dt>Living like {$(s.spend)} a year today</dt><dd className="hx-red">{$(nominalAt(s, A, s.spend))}<small className="hx-dim"> a year in {yearAt(s, A)}</small></dd>
        {s.ssAmount > 0 && <><dt>Social Security from {s.ssAge}</dt><dd className="hx-blue">{$(s.ssAmount)}<small className="hx-dim"> a year today</small></dd></>}
        <dt>You put in now</dt><dd className="hx-gold" data-testid="ret-contrib">{month(now.user)}<small className="hx-dim"> a month</small></dd>
        {now.match > 0 && <><dt>Employer adds</dt><dd className="hx-gold">{month(now.match)}<small className="hx-dim"> a month</small></dd></>}
      </dl>
      <p data-testid="ret-lasts" style={{ marginTop: 10 }}><Lasts s={s} run={b.mid} /></p>
      <p className="hx-dim" data-testid="ret-lasts-bands">Conservative: <Lasts s={s} run={b.low} /> Optimistic: <Lasts s={s} run={b.high} /></p>
    </>
  );
}

function Target({ s, t }) {
  const A = s.retireAge;
  const m = t.mid;
  const acct = s.accounts.find((a) => a.id === m.targetId);
  const where = acct ? acct.name : "savings";
  const now = contribNow(s);
  const line = (x) => {
    if (x.retireNow) return "You'd retire now, so nothing more goes in.";
    if (x.extra === null) return "Not reachable by saving more (check the spending and ages).";
    if (x.floor) return `Enough already, even with nothing more into ${where}.`;
    return x.extra >= 0 ? `${month(x.extra)} a month more into ${where}` : `${month(-x.extra)} a month less into ${where}`;
  };
  return (
    <>
      <div className="hx-card-head"><b>Retire at {A}, living like {$(s.spend)} a year today</b></div>
      <dl className="hx-kv">
        <dt>You need at {A}</dt><dd><span className="hx-gold" data-testid="ret-need">{$(m.need)}</span></dd>
        <dt></dt><dd className="hx-dim">{both(s, A, m.need)}</dd>
        <dt>With what you put in now</dt><dd><span className="hx-gold" data-testid="ret-have">{$(m.have)}</span></dd>
      </dl>
      <p className="hx-big" data-testid="ret-extra"><small>{line(m)}</small></p>
      {!m.floor && !m.retireNow && m.extra !== null && <p className="hx-dim" data-testid="ret-total">That is {month(Math.max(0, now.user + m.extra))} a month from you in all{now.match > 0 ? `, plus ${month(now.match)} from your employer` : ""} (today's dollars, rising with inflation).</p>}
      <p className="hx-dim" data-testid="ret-target-bands">Conservative returns: {line(t.low)}. Optimistic: {line(t.high)}.</p>
      <p className="hx-dim">Spending is after tax: traditional money is grossed up at {pct(s.tradTax)}, brokerage gains at {pct(s.cgTax)}.</p>
    </>
  );
}

function Earliest({ s, e }) {
  const at = (x) => (x ? `${x.age} (${yearAt(s, x.age)})` : `not before ${s.lifeAge}`);
  return (
    <>
      <div className="hx-card-head"><b>Earliest you can retire, with what you put in now</b></div>
      {e.mid
        ? <><p className="hx-big hx-gold" data-testid="ret-earliest">Age {e.mid.age}<small> in {yearAt(s, e.mid.age)}</small></p>
            <p className="hx-dim">With {$(e.mid.run.atRetire)} saved then (today's dollars){both(s, e.mid.age, e.mid.run.atRetire)}, living like {$(s.spend)} a year today until {s.lifeAge}.</p></>
        : <p className="hx-big" data-testid="ret-earliest"><small>Not before {s.lifeAge}: the money never lasts. Try Target mode to see what it takes.</small></p>}
      <p className="hx-dim" data-testid="ret-earliest-bands">Conservative: {at(e.low)} · Optimistic: {at(e.high)}</p>
    </>
  );
}

function EarlyAccess({ s, run }) {
  const A = s.retireAge;
  let body;
  if (A >= UNLOCK_AGE) body = <p className="hx-dim">Retiring at {A}: every account is open by then, so there is no gap.</p>;
  else if (!run.gap.length) body = <p className="hx-dim" data-testid="ret-gap-none">Your cash and brokerage cover ages {A} to {UNLOCK_AGE - 1} on their own: no gap before 59½.</p>;
  else {
    const total = run.gap.reduce((t, g) => t + g.amount, 0);
    const first = run.gap[0].age, last = run.gap[run.gap.length - 1].age;
    body = (
      <>
        <p data-testid="ret-gap">Ages {first}{last !== first ? ` to ${last}` : ""} need {$(total)} (today's dollars, about {$(total / run.gap.length)} a year) from accounts that are locked until 59½: 401(k), IRA, Roth earnings, HSA.</p>
        <p className="hx-dim">Ways to bridge it: Roth contributions (not earnings) can come out any time; the rule of 55 opens the 401(k) of the job you leave in or after the year you turn 55; 72(t) equal yearly payments; a Roth conversion ladder (each conversion waits five years). Or more in the brokerage account.</p>
      </>
    );
  }
  return <section className="hx-card" data-testid="ret-early"><div className="hx-card-head"><b>Before 59½</b></div>{body}</section>;
}

function YearTable({ s, run }) {
  return (
    <details className="hx-card hx-details" data-testid="ret-years">
      <summary><b>Year by year</b><span className="hx-dim">today's dollars, expected returns</span></summary>
      <Grid head={["Age", "Year", "Saved at start", "Put in", "Taken out", "Of that, tax", "Saved at start (that year's $)"]}
        rows={run.rows.map((r) => [
          r.age, yearAt(s, r.age),
          <span className={r.start < 0 ? "hx-red" : "hx-gold"}>{$(r.start)}</span>,
          r.contrib + r.match ? <span className="hx-gold">{$(r.contrib + r.match)}</span> : "",
          r.out ? <span className="hx-red">{$(r.out)}{r.short ? " (short)" : ""}</span> : r.short ? <span className="hx-red">short {$(r.short)}</span> : "",
          r.tax ? <span className="hx-red">{$(r.tax)}</span> : "",
          $(nominalAt(s, r.age, r.start)),
        ])} />
      <p className="hx-dim">Withdrawal order: cash, brokerage, traditional, Roth, HSA. Not counted: required minimum distributions, tax on Social Security, state tax.</p>
    </details>
  );
}

