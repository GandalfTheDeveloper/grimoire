// "What did it cost you". The sheet typed these figures; here they are formulas (spec 5.5), so they follow
// the inputs. The formula check at the bottom compares each one with the number typed on the sheet.
import { CHECKS, INPUTS, T, P, R100 } from "./rivian.js";
import { approxK, approxYr } from "./rivianText.js";
import { Val, Row, Say, Grid } from "./goalui.jsx";

export default function RivianCost({ ctx, cells }) {
  const { r, s } = ctx;
  const c = r.cost, v = r.v;
  const V = (props) => <Val ctx={ctx} {...props} />;
  const checks = CHECKS.filter(([k]) => cells[k]).map(([k, label, get]) => {
    const typed = cells[k].value, live = get(r);
    const pct = typed ? ((live - typed) / Math.abs(typed)) * 100 : NaN;
    return { k, label, typed, live, pct };
  });

  return (
    <>
      <section className="hx-card" data-testid="rc-items">
        <Say testid="rc-B2" strong>{s.W_B2}</Say>
        <Grid head={["Item", "Total"]} rows={[
          ["Rivian savings (2027–28)", <V fmt="T" x={c.save} tone="gold" testid="rc-C5" />],
          ["Miata sale, put into the down payment", <V fmt="T" x={c.miata} />],
          ["Upfront (sales tax, fees, charger)", <V fmt="T" x={c.upfront} tone="red" />],
          [<span key="b8" data-testid="rc-B8">{s.W_B8}</span>, <V fmt="T" x={c.loan} tone="red" testid="rc-C8" />],
          [<span key="b9">{s.W_B9}</span>, <V fmt="T" x={c.ins} tone="red" />],
          ["Registration renewals", <V fmt="T" input="W!C10" x={v["W!C10"]} />],
          ["Tires (2 sets)", <V fmt="T" input="W!C11" x={v["W!C11"]} />],
          ["Home charging", <V fmt="T" input="W!C12" x={v["W!C12"]} />],
          ["Maintenance", <V fmt="T" input="W!C13" x={v["W!C13"]} />],
          [<b key="all">All-in</b>, <V fmt="T" x={c.allIn} tone="red" testid="rc-C14" />],
        ]} />
        <p className="hx-dim" data-testid="rc-D8">{s.W_D8}</p>
      </section>

      <section className="hx-card" data-testid="rc-invest">
        <Say>If you invested those same amounts on the same schedule instead, by the end of 2033 you’d have:</Say>
        <Grid head={["Yearly return", "You’d have", "Growth you give up"]} rows={c.invest.map((x, i) => [
          <V key="r" input={`W!B${19 + i}`} x={x.rate} />,
          <span key="h" className="hx-gcalc hx-gold" data-testid={`rc-have-${i}`}>{R100(x.have)}</span>,
          <span key="g" className="hx-gcalc" data-testid={`rc-growth-${i}`}>{R100(x.growth)}</span>,
        ])} />
        <Say testid="rc-B23">{s.W_B23}</Say>
        <Row label={<V fmt="T" x={c.perMonth7} tone="red" testid="rc-B25" />} items={[{ node: <span className="hx-gcalc">/ month for 7 years</span> }]} />
        <Say testid="rc-B26">{s.W_B26}</Say>
      </section>

      <section className="hx-card" data-testid="rc-untouched">
        <div className="hx-card-head"><b>If instead of driving a rivian, I just invested ALL this money</b></div>
        <Grid head={["Years left untouched after 2033", "Worth (future dollars)", s.W_D30, "Yearly income it supports (4% rule, today’s dollars)"]}
          rows={[
            ...c.untouched.map((u, i) => [
              <V key="y" input={`W!B${31 + i}`} x={u.years} />,
              <span key="w" className="hx-gcalc hx-gold" data-testid={`rc-worth-${i}`}>{approxK(u.worth)}</span>,
              <span key="t" className="hx-gcalc" data-testid={`rc-today-${i}`}>{approxK(u.today)}</span>,
              <span key="i" className="hx-gcalc" data-testid={`rc-income-${i}`}>{approxYr(u.income)}</span>,
            ]),
            ["Age 65", <span key="a" className="hx-gcalc hx-gold" data-testid="rc-age65">{approxK(c.age65.worth, false)}</span>, "", ""],
          ]} />
        <p className="hx-dim">Grows at the second row's yearly return ({P(v["W!B20"])}). Today's dollars take out {P(v["M!F78"])} a year from 2026 to the year it's cashed out. Age 65 uses your age in 2026.</p>
      </section>

      <section className="hx-card" data-testid="rc-extra">
        <div className="hx-card-head"><b>Numbers from inside the sentences</b></div>
        <p className="hx-dim">On the sheet these were typed into the text. Here they are numbers you can change.</p>
        {INPUTS.filter((x) => x.key.startsWith("X!")).map((x) => (
          <Row key={x.key} label={x.label} items={[{ node: <V input={x.key} x={v[x.key]} /> }]} />
        ))}
      </section>

      {checks.length > 0 && (
        <details className="hx-card hx-details" data-testid="rc-check">
          <summary><b>Formula check</b> <span className="hx-dim">against the numbers typed on the sheet</span></summary>
          <p className="hx-dim">Each figure here was typed on the sheet and is now a formula. At the sheet's inputs they all landed within 1%. If you change inputs, the differences grow; that's expected.</p>
          <Grid head={["Figure", "Typed on the sheet", "Live", "Difference"]} rows={checks.map((x) => [
            x.label, <span key="t" className="hx-gcalc">{T(x.typed)}</span>, <span key="l" className="hx-gcalc">{T(x.live)}</span>,
            <span key="d" className={`hx-gcalc${Math.abs(x.pct) > 1 ? " hx-flag" : ""}`} data-testid={`rc-diff-${x.k}`}>{Number.isFinite(x.pct) ? `${x.pct >= 0 ? "+" : ""}${x.pct.toFixed(2)}%` : "–"}</span>,
          ])} />
        </details>
      )}
    </>
  );
}
