// Grimoire backend, The Hoard handler (backend 0.9.0).
// The Hoard is in the Vault from day one, so in practice only the encrypted twins are used:
// budget_dataenc (plan, income, accounts, balances, rules, goals, retirement, mortgage) and budget_txenc
// (transactions). Each row is the standard envelope plus one Payload column of scrambled text; the record type
// is inside it. The plain names are listed because that is how a handler declares a collection (its twin
// <name>enc is then allowed automatically), and so the per-app "Stop encrypting" switch keeps working.
// Nothing here interprets the app's fields.
//
// budget_market (round B5, 0.9.0) is the one exception: a script-written PUBLIC data tab (charter section 4).
// Grim_Market.gs fills it weekly from FRED (public mortgage-rate, Treasury and Fed funds series). Devices read it
// through the normal sync; "readOnly" makes the sync refuse any device write to it.
function grimApp_budget_() {
  return {
    tabs: ["data", "tx", "market"],
    readOnly: ["market"],
    files: false,
  };
}
