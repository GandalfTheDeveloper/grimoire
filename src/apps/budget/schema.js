// The Hoard's records. The app is in the Vault from day one, so the Sheet only ever holds the standard
// envelope columns plus one encrypted Payload column (tabs budget_dataenc and budget_txenc: the core's
// encrypted twin of each collection is named <collection>enc).
//
// Two collections, each record = { Type, Data }: the record type lives INSIDE the encrypted payload (spec 4.1),
// so the Sheet cannot even tell a plan line from a balance.
//   data : everything except transactions (types below)
//   tx   : transactions (round B2; defined now so the tab and its encryption exist from the start)
//
// Types in "data" (Data is a JSON object; add fields later, never rename or remove):
//   section  { name, kind: "spend" | "saving", order }
//   linev    one VERSION of a plan line, in force from its month on:
//            { lineId, effective: "YYYY-MM", name, sectionId, amount, cadence: monthly|annual|irregular|onetime,
//              month (1-12, annual), date ("YYYY-MM-DD", one time), account (account id), pullDate (text),
//              provider, notes, order, ended (true = the line stops from this month) }
//   income   one version of income, in force from its month on:
//            { effective, grossYear, checksPerYear, lines: [{ name, kind: "tax" | "benefit", perCheck }] }
//   account  { name, kind (see ACCOUNT_KINDS in plan.js), order, archived }
//   bal      a manual balance: { accountId, month: "YYYY-MM", amount }  (owed amounts entered as positive)
//   rule     a sorting rule (spec 4.5): { order, pattern, action, months?, amountMin?, amountMax?,
//            firstEachMonth?, account?, days?, on? ("desc" = test the short description), note? }
//   goal     goal-tool inputs from the seed: { tool: "rivian", source, cells: { "<sheet>!<cell>": { value, label,
//            assumption } } }. Several may exist (the B3 add-on brings numbers that were inside sentences);
//            they merge by cell, later records winning (rivian.js goalCells).
//   goalin   the Goals screen's own settings, one record per tool (new ones get the neutral id hx-goals-1; newest wins if two exist):
//            { tool, values: { "M!C5": number, ... } (edits over the seed's numbers), linkIncome (off by default),
//              track: { source: "account" | "manual", accountId, start: "YYYY-MM", baseline } }
//   goalbal  a typed progress entry for the savings tracker: { tool, month: "YYYY-MM", amount }
//   profile  a saved column mapping for a bank file the app did not recognise:
//            { name, kind: "spend" | "hist", headerKey, map: { field: header }, sign, dateFmt }
//   acctmap  which app account a file's account belongs to: { key (account text, long numbers cut to the
//            last four), accountId }
//   batch    one import: { at, files: [{ kind, rows }], ranges: [{ kind, name, accounts, from, to }], summary }
//   idkey    the secret transaction ids are made with (spec 4.2): { secret }. One record, fixed id.
//   retscen  one retirement scenario (round B4; fields in retscen.js). Random ids.
//   retpin   which scenario is the pinned Current plan: { scenarioId }. One record, fixed neutral id hx-pin-1.
//   loan     the mortgage (round B5; fields in mortgage.js). One record, fixed neutral id hx-loan-1.
//   escrow   one version of the escrow part of the payment: { effective, taxes, insurance, other } (monthly).
//
// Third collection "market" (round B5): PUBLIC market data written only by the Apps Script (charter section 4,
// tab budget_market). Readable columns, never encrypted, read-only for the app (core publicCollection).
// Type in "tx": tx (see actuals.js for its fields).
export const RECORD_FIELDS = { Type: "text", Data: "json" };
export const MARKET_FIELDS = { Date: "text", Mortgage30: "number", Treasury10: "number", FedFunds: "number" };
export const COLLECTIONS = [
  { name: "data", fields: RECORD_FIELDS },
  { name: "tx", fields: RECORD_FIELDS },
  { name: "market", fields: MARKET_FIELDS, publicData: true },
];
export const TYPES = ["section", "linev", "income", "account", "bal", "rule", "goal", "profile", "acctmap", "batch", "idkey", "tx", "goalin", "goalbal", "retscen", "retpin", "loan", "escrow"];
// Which collection a record type lives in.
export const collOf = (type) => (type === "tx" ? "tx" : "data");

export const fromRecord = (r) => ({ id: r.id, type: r.Type, data: r.Data && typeof r.Data === "object" ? r.Data : {}, createdAt: r.createdAt, updatedAt: r.updatedAt });
export const toFields = (type, data) => ({ Type: type, Data: data });

// The six section names from the approved spec (public, no amounts). Offered as a one-tap start
// when there is no plan yet; nothing is created until Isaac taps it.
export const STANDARD_SECTIONS = [
  ["House/Car", "spend"], ["Saving", "saving"], ["Subscriptions", "spend"],
  ["Staples", "spend"], ["Spending", "spend"], ["One-time/Annual", "spend"],
];
