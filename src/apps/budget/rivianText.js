// The Rivian tool's generated sentences, word for word from the sheet, with the numbers filled in live
// (spec 3.7). Wording only: every number comes from computeRivian() in rivian.js.
import { T, P, K, R100, R10, plain, int } from "./rivian.js";

const k = (x) => K(x, false); // 50k (no $)

export function sentences(r) {
  const { v, main: m, cost: c } = r;
  const g = m.goals, E9 = g.E9, E8 = g.E8;
  const { C53, C54, C60, C61, F112 } = m;
  const J112 = m.y120[2].leftYear, K112 = m.y120[2].leftMonth, J113 = m.y120[3].leftYear, K113 = m.y120[3].leftMonth, K121 = m.y130[2].leftMonth;
  const C5 = v["M!C5"];
  return {
    // row 11
    C11: `${T((F112 + C61) / 2)} - ${T((F112 + C54) / 2)} (After Rivian, 2029 $)`,
    D11: `2029 spending is ${T(F112 / 12)}/mo with inflation. Plus the Rivian loan + insurance: keeping the Miata = ${T(F112 / 12 + C53)}/mo (${T((F112 + C54) / 2)} for 6 months); selling the Miata = ${T(F112 / 12 + C60)}/mo (${T((F112 + C61) / 2)} for 6 months). After buying the Rivian, ${T(E9 - C54)}/year (${T((E9 - C54) / 12)}/mo) is freed up keeping the Miata, or ${T(E9 - C61)}/year (${T((E9 - C61) / 12)}/mo) selling it. That money could go to lifestyle or the emergency fund as needed.`,
    // rows 13-25
    C13: `${T(C5)} / Year`,
    E14: `${P(v["M!F88"])} Contribution, get employer match`,
    I14: `I would NEED ${T(v["M!C29"])} cash for fees and Charger install costs`,
    F17: `This is ${T(E8)} / month while saving for the Rivian, which would turn to ${T(E8 - C53)} - ${T(E8 - C60)} / month additional after financing a ${k(v["M!F86"])} Rivian and paying ${T(C53)} - ${T(C60)} / month on the loan / insurance (${T(C54)} - ${T(C61)} / year). = ${T(E9 - C54)} - ${T(E9 - C61)} a year additional that I would no longer be putting towards the Rivian (keep Miata - sell Miata)`,
    G18: `This is ${T(m.at120.C18 / 12)} additional / month (today's dollars). After the Rivian in 2029, with inflation, that comes out to ${T(J112)} / year or ${T(K112)} / month keeping the Miata (${T(J113)} / ${T(K113)} selling it), and I have an insured Rivian`,
    C20: `${plain(v["M!C8"])} / Year`,
    F23: `In this situation, I get the Rivian, AND get to contribute ${T(m.at130.C21 - m.at120.C14)} more per year into a 401K, AND have ${T(m.at130.C25 - m.at120.C18)} more leftover per year than at ${K(C5)} (2029 after Rivian: ${T(K121)} / month keeping the Miata), which is a bit healthier`,
    // rows 27-62
    C27: `${T(v["M!F86"])} Rivian Jan 2029`,
    H27: `${k(v["M!F87"])} Rivian Jan 2029`,
    B49: `saving half of monthly increase making ${k(C5)}/year starting in January`,
    B56: `saving half of monthly increase making ${k(C5)}/year starting in January + Selling Miata`,
    // rows 64-66
    B64: `If I save half of my monthly increase @ ${T(C5)}/year in a HYSA = ${T(m.s55[3].down)} down payment (${T(m.s55[4].down)} with the Miata sold). The ${T(m.s55[3].upfront)} upfront is paid separately`,
    B65: `I need to be making a minimum of ${T(m.minimum.today)}/year (${T(m.minimum.y2029)} with 2029 inflation) to afford the ${T(v["M!F86"])} Rivian with a ${T(v["M!C35"])} down payment, AND I would need ${T(m.s55[1].upfront)} up front cash`,
    C66: "And even then, I would be making a seriously poor financial decision and would see ZERO lifestlye increase, but a cost of living increase. ",
    // assumption notes with numbers in them
    H83: `Same ${P(v["M!F83"])} your original payments implied`,
    H85: `Implied by your original ${K(v["X!origHigh"])} - ${K(v["X!origLow"])}`,
    H89: `Your choice: ${K(v["M!F89"])}/yr (about ${Number.isFinite(v["M!F89"] / v["M!C8"]) ? `${(v["M!F89"] / v["M!C8"] * 100).toFixed(1)}%` : "–"}), not a full 10%`,
    // table headings
    F91: K(C5), H91: K(v["M!C8"]), F100: K(v["M!F86"]), H100: K(v["M!F87"]),
    B108: `Year by year at ${K(C5)} (spending inflated, 2029 = after buying)`,
    B117: `Year by year at ${K(v["M!C8"])} (spending inflated, 2029 = after buying)`,
    B126: `Minimum salary for ${K(v["M!F86"])} Rivian w/ ${K(v["M!C35"])} down (no 401K, zero leftover)`,
    p1: K(v["M!F86"]), p2: K(v["M!F87"]),

    // What did it cost you
    W_B2: `With the Miata sold and the ${T(c.down)} down payment, the all-in cost over 7 years is about ${R100(c.allIn)}:`,
    W_B8: `Loan payments (${T(c.loanMonth)} × ${int(c.term)})`,
    W_D8: `interest is only ${T(c.interest)}, and thats at a ${P(v["M!F83"])} interest rate`,
    W_B9: `Insurance (${T(c.insMonth)} × ${int(c.term)})`,
    W_B23: `About ${K(c.allIn)} spent on the car, or about ${K(c.invest[1].have)} if invested at ${P(v["W!B20"])}. The likely extras (insurance increases, tint, subscriptions) would add another $${k(v["X!extrasLow"]).replace(/k$/, "")}–${k(v["X!extrasHigh"])} to the spending side.`,
    W_B26: `If I sell the car for ${k(v["X!resale"])} after ${int(v["X!resaleYears"])} years, that nullifies the opportunity cost, but I will have spent ${int(Math.round(c.allIn / 1000))} grand to drive a car for ${int(v["X!resaleYears"])} years (${R10(c.driveMonth)} / month to drive it) and would have no car. `,
    W_D30: `Worth in today’s dollars (≈${P(v["M!F78"])} inflation)`,
  };
}

// "~$324k" (the sheet's untouched table), "~$6,800/yr", and "~957k" for the Age 65 row (typed without $).
export const approxK = (x, dollar = true) => (Number.isFinite(x) ? `~${dollar ? "$" : ""}${Math.round(x / 1000).toLocaleString("en-US")}k` : "–");
export const approxYr = (x) => (Number.isFinite(x) ? `~${R100(x)}/yr` : "–");
