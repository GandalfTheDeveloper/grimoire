// "Rivian Math and Future Projections", in the sheet's order and wording. White underlined numbers are the
// sheet's typed cells (tap to change); everything else is calculated live.
import { INPUTS, fillLabel } from "./rivian.js";
import { Val, Row, Say, Grid } from "./goalui.jsx";

const SCEN = [
  ["Debt!"], ["Selling the miata and saving some money"], ["This is a \"save up a good amount\" situation"], ["B49"], ["B56"],
];

export default function RivianMath({ ctx }) {
  const { r, s } = ctx;
  const m = r.main, g = m.goals;
  const V = (props) => <Val ctx={ctx} {...props} />;
  const typedDown = [["M!C28", "M!H28"], ["M!C35", "M!H35"], ["M!C42", "M!H42"], null, null];

  return (
    <>
      <section className="hx-card" data-testid="rv-goals">
        <div className="hx-card-head"><b>Future Projections / Goals</b></div>
        <Row label="Current " items={[{ node: <V input="M!C2" x={g.C2} />, unit: "/ Year" }]} />
        <Row label="Take home after tax" items={[{ node: <V input="M!C3" x={g.C3} />, unit: "/ Year" }, { node: <V x={g.E3} tone="blue" />, unit: "/ month" }]} />
        <Row label="" items={[{ node: <V x={g.C4} tone="blue" />, unit: "/ Month" }]} />
        <Row label="Goal" items={[{ node: <V input="M!C5" x={g.C5} />, unit: "/ Year" }]} />
        <Row label="Take home after tax" items={[{ node: <V x={g.C6} tone="blue" testid="rv-C6" />, unit: "/ Year" }, { node: <V x={g.E6} tone="blue" testid="rv-E6" />, unit: "Additional after tax" }]} />
        <Row label="" items={[{ node: <V x={g.C7} tone="blue" />, unit: "/ Month" }, { node: <V x={g.E7} tone="blue" />, unit: "Additional after tax" }]} />
        <Row label="Stretch Goal" items={[{ node: <V input="M!C8" x={g.C8} />, unit: "/ Year" }, { node: <V x={g.E8} tone="gold" testid="rv-E8" />, unit: "Put away for the Rivian for 2 years until 2029 R3X release" }]} />
        <Row label="" items={[{ node: <V x={g.C9} tone="blue" testid="rv-C9" />, unit: "/ Year" }, { node: <V x={g.E9} />, unit: "Additional spending money / year" }]} />
        <Row label="" items={[{ node: <V x={g.C10} tone="blue" />, unit: "/ Month" }, { node: <V x={g.E10} />, unit: "Additional spending money / month" }]} />
        <Row label="Emergency Fund Goal (6 Months)" items={[{ node: <span className="hx-gcalc" data-testid="rv-C11">{s.C11}</span> }]} />
        <Say testid="rv-D11">{s.D11}</Say>
      </section>

      <section className="hx-card" data-testid="rv-120">
        <div className="hx-card-head"><b data-testid="rv-C13">{s.C13}</b></div>
        <Say testid="rv-I14" strong>{s.I14}</Say>
        <Row label="401K" items={[{ node: <V x={m.at120.C14} tone="gold" />, unit: s.E14 }]} />
        <Row label="Income Tax" items={[{ node: <V x={m.at120.C15} tone="red" /> }]} />
        <Row label="Current spending" items={[{ node: <V x={m.at120.C16} tone="red" /> }]} />
        <Row label="Towards the Rivian" items={[{ node: <V x={m.at120.C17} tone="gold" /> }]} />
        <Say testid="rv-F17">{s.F17}</Say>
        <Row label="Leftover for lifestyle creep" items={[{ node: <V x={m.at120.C18} testid="rv-C18" /> }]} />
        <Say testid="rv-G18">{s.G18}</Say>
      </section>

      <section className="hx-card" data-testid="rv-130">
        <div className="hx-card-head"><b data-testid="rv-C20">{s.C20}</b></div>
        <Row label="401K" items={[{ node: <V x={m.at130.C21} tone="gold" />, unit: "10% Contribution" }]} />
        <Row label="Tax" items={[{ node: <V x={m.at130.C22} tone="red" /> }]} />
        <Row label="Current spending" items={[{ node: <V x={m.at130.C23} tone="red" /> }]} />
        <Row label="Towards the Rivian" items={[{ node: <V x={m.at130.C24} tone="gold" /> }]} />
        <Say testid="rv-F23">{s.F23}</Say>
        <Row label="Leftover for lifestyle creep" items={[{ node: <V x={m.at130.C25} testid="rv-C25" /> }]} />
      </section>

      <section className="hx-card" data-testid="rv-scen">
        {SCEN.map(([title], i) => {
          const a = m.s55[i], b = m.s65[i];
          const name = title === "B49" ? s.B49 : title === "B56" ? s.B56 : title;
          const td = typedDown[i];
          const up = i === 0;
          return (
            <Grid key={i} testid={`rv-scen-${i}`} caption={name} head={["", s.C27, s.H27]} rows={[
              ["Down Payment", td ? <V input={td[0]} x={a.down} /> : <V x={a.down} tone="gold" testid={`rv-down55-${i}`} />, td ? <V input={td[1]} x={b.down} /> : <V x={b.down} tone="gold" />],
              ["Upfront for fees and charger install", up ? <V input="M!C29" x={a.upfront} /> : <V x={a.upfront} />, up ? <V input="M!H29" x={b.upfront} /> : <V x={b.upfront} />],
              [i === 0 ? "Loan / Month" : "Loan / month", <V x={a.loan} tone="red" testid={`rv-loan55-${i}`} />, <V x={b.loan} tone="red" />],
              ["Insurance", up ? <V input="M!C31" x={a.ins} /> : <V x={a.ins} />, up ? <V input="M!H31" x={b.ins} /> : <V x={b.ins} />],
              ["/ Month (Loan + Insurance)", <V x={a.perMonth} tone="red" />, <V x={b.perMonth} tone="red" />],
              ["/ Year (Loan + Insurance)", <V x={a.perYear} tone="red" />, <V x={b.perYear} tone="red" />],
              ["Intrest over 5 years", <V x={a.interest} />, <V x={b.interest} />],
            ]} />
          );
        })}
        <Say testid="rv-B64">{s.B64}</Say>
        <Say testid="rv-B65">{s.B65}</Say>
        <Say strong>{s.C66}</Say>
      </section>

      <section className="hx-card" data-testid="rv-assume">
        <div className="hx-card-head"><b>Assumptions (edit the blue cells; everything above recalculates)</b></div>
        <p className="hx-dim">In The Hoard the sheet's blue cells are the white underlined numbers. Tap one to change it.</p>
        {INPUTS.filter((x) => x.group === "assume" && x.key.startsWith("M!")).map((x) => (
          <Row key={x.key} label={fillLabel(x.label, r.v)} items={[{ node: <V input={x.key} x={r.v[x.key]} />, unit: noteFor(x, s) }]} />
        ))}
      </section>

      <section className="hx-card">
        <Grid testid="rv-tax" caption="Tax calc (2026 brackets, traditional 401K is pre-tax)" head={["", s.F91, s.H91]} rows={[
          ["Gross salary", <V fmt="T" x={m.t120.gross} />, <V fmt="T" x={m.t130.gross} />],
          ["401K (pre-tax)", <V fmt="T" x={m.t120.k401} tone="gold" />, <V fmt="T" x={m.t130.k401} tone="gold" />],
          ["Taxable income", <V fmt="T" x={m.t120.taxable} />, <V fmt="T" x={m.t130.taxable} />],
          ["Federal income tax", <V fmt="T" x={m.t120.fed} tone="red" />, <V fmt="T" x={m.t130.fed} tone="red" />],
          ["FICA (SS + Medicare)", <V fmt="T" x={m.t120.fica} tone="red" />, <V fmt="T" x={m.t130.fica} tone="red" />],
          ["Total tax", <V fmt="T" x={m.t120.total} tone="red" />, <V fmt="T" x={m.t130.total} tone="red" />],
          ["Take home after tax", <V fmt="T" x={m.t120.takeHome} tone="blue" testid="rv-F98" />, <V fmt="T" x={m.t130.takeHome} tone="blue" />],
        ]} />
      </section>

      <section className="hx-card">
        <Grid testid="rv-hysa" caption="Rivian savings in a HYSA" head={["", s.F100, s.H100]} rows={[
          ["Monthly contribution", <V fmt="T" x={m.hysa.monthly} tone="gold" />, <V fmt="T" x={m.hysa.monthly} tone="gold" />],
          ["After-tax HYSA rate", <V fmt="P" x={m.hysa.rate} />, <V fmt="P" x={m.hysa.rate} />],
          ["HYSA balance at purchase", <V fmt="T" x={m.hysa.balance} tone="gold" testid="rv-F103" />, <V fmt="T" x={m.hysa.balance} tone="gold" />],
          ["  of which interest earned", <V fmt="T" x={m.hysa.interest} tone="gold" />, <V fmt="T" x={m.hysa.interest} tone="gold" />],
          ["Upfront fees + charger (paid separately, NOT from this fund)", <V fmt="T" x={m.s55[3].upfront} />, <V fmt="T" x={m.s65[3].upfront} />],
          ["Down payment", <V fmt="T" x={m.hysa.balance} tone="gold" />, <V fmt="T" x={m.hysa.balance} tone="gold" />],
        ]} />
      </section>

      {[[m.y120, s.B108, "rv-y120"], [m.y130, s.B117, "rv-y130"]].map(([rows, cap, id]) => (
        <section className="hx-card" key={id}>
          <Grid testid={id} caption={cap} head={["Year", "Salary", "401K", "Tax", "Spending", "Rivian savings / car cost", "Leftover / yr", "Leftover / mo"]}
            rows={rows.map((y) => [y.label.replace("{p1}", s.p1).replace("{p2}", s.p2), <V fmt="T" x={y.salary} />, <V fmt="T" x={y.k401} tone="gold" />, <V fmt="T" x={y.tax} tone="red" />,
              <V fmt="T" x={y.spending} tone="red" />, <V fmt="T" x={y.car} tone="red" />, <V fmt="T" x={y.leftYear} />, <V fmt="T" x={y.leftMonth} />])} />
        </section>
      ))}

      <section className="hx-card" data-testid="rv-min">
        <div className="hx-card-head"><b>{s.B126}</b></div>
        <Row label="Using today's spending" items={[{ node: <V fmt="T" x={m.minimum.today} testid="rv-F127" />, unit: "Solved inside the 22% bracket" }]} />
        <Row label="Using 2029 spending (inflated)" items={[{ node: <V fmt="T" x={m.minimum.y2029} /> }]} />
      </section>
    </>
  );
}

function noteFor(x, s) {
  if (x.key === "M!F83") return s.H83;
  if (x.key === "M!F85") return s.H85;
  if (x.key === "M!F89") return s.H89;
  return x.note || "";
}
