// Retirement scenarios as records (round B4). Two record types in "data", both encrypted like everything else:
//   retscen  one saved scenario: { name, ageNow, retireAge, lifeAge, salary, raise, inflation, retPre, retPost,
//            cashRet, spread, spend, ssAmount, ssAge, tradTax, cgTax, extraTo, accounts: [{ id, name, tax,
//            start, fromAccountId, basisPct, contribMode: "amount" | "pct", contrib, match }] }
//            Percents are fractions; money is today's dollars a year. Random ids (newId), so nothing readable
//            ends up in the Sheet's Id column.
//   retpin   which scenario is the pinned "Current plan": { scenarioId }. One record, fixed neutral id
//            hx-pin-1 (newest edit wins if two devices pin different ones before syncing).
import { ofType, accountsOf, balanceAt, monthOf, planForMonth } from "./plan.js";
import { makeDerive } from "./actuals.js";
import { normalize, DEFAULTS } from "./retire.js";

export const PIN_ID = "hx-pin-1";

export const scenariosOf = (records) => ofType(records, "retscen")
  .map((r) => ({ id: r.id, createdAt: r.createdAt || 0, data: r.data }))
  .sort((a, b) => a.createdAt - b.createdAt || String(a.data.name).localeCompare(String(b.data.name)));

export function pinnedId(records) {
  let best = null;
  for (const r of ofType(records, "retpin")) if (!best || (r.updatedAt || 0) > (best.updatedAt || 0)) best = r;
  const id = best && best.data ? best.data.scenarioId : "";
  return ofType(records, "retscen").some((r) => r.id === id) ? id : "";
}
export const pinRecordId = (records) => (ofType(records, "retpin")[0] || {}).id || PIN_ID;

// Balances' kinds -> a guess at the tax treatment (Isaac checks each one; an IRA can be either kind).
const TAX_OF_KIND = { k401: "trad", ira: "trad", brokerage: "taxable", hsa: "hsa" };

// A new scenario: investment accounts from Balances (linked, so starting balances follow them) and this
// month's gross salary from the Plan. Ages and spending are left empty for Isaac to fill in.
export function newScenario(records, name = "My plan", newId = () => Math.random().toString(36).slice(2, 10)) {
  const accounts = accountsOf(records).filter((a) => TAX_OF_KIND[a.kind]).map((a) => ({
    id: newId(), name: a.name, tax: TAX_OF_KIND[a.kind], start: 0, fromAccountId: a.id, basisPct: 1, contribMode: "amount", contrib: 0, match: 0,
  }));
  const inc = planForMonth(records, monthOf()).income;
  return { ...DEFAULTS, name, salary: inc ? inc.grossYear : null, accounts, extraTo: accounts[0] ? accounts[0].id : "" };
}

// Starting balances: a linked account takes its latest balance from Balances (typed, imported or derived).
// Returns the scenario ready for the engine, plus where each start came from.
export function resolved(records, data, month = monthOf()) {
  const s = normalize(data);
  const derive = makeDerive(records);
  const from = {};
  s.accounts = s.accounts.map((a) => {
    if (!a.fromAccountId) return a;
    const b = balanceAt(records, a.fromAccountId, month, derive);
    from[a.id] = b ? { month: b.month, carried: b.carried } : { none: true };
    return { ...a, start: b ? b.amount : 0 };
  });
  return { s, from };
}
