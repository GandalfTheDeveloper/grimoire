# The Hoard — budget app spec (`budget`)

> **Status: approved by Isaac 2026-11-23 (charter v1.7). Round B1 built 2026-11-23 (app 0.12.0, backend 0.8.0). Round B2 (imports) built 2026-11-23 (app 0.13.0, backend unchanged at 0.8.0); device checks N1–N3 passed 2026-11-23, including a real import. Round B3 (Goals) built 2026-11-23 (app 0.14.0, backend unchanged at 0.8.0); device checks O1–O3 passed 2026-12-02, including Isaac's real Rivian numbers. Round B4 (Retirement) built 2026-12-02 (app 0.15.0, backend unchanged at 0.8.1) and passed device checks Q1–Q3 2026-12-02. Round B5 (Mortgage + market data) built 2026-12-02 (app 0.16.0, backend 0.9.0); device checks R1–R4 to do.**
> This file lives in the **public** GitHub repo, so it never contains personal figures (income, balances, amounts, merchant names, account names or numbers). All of those are data, entered or imported in the app and stored encrypted in the Sheet. Examples below are generic.

---

## 1. What it is

One Grimoire app with seven sections that share the same income, accounts and balances:

| Section | Purpose |
|---|---|
| **Overview** | A month at a glance: money in, spending, saved; each section against plan; 12-month trends; savings and net worth lines; "last import" badge; count of transactions to review |
| **Plan** | Income and the budget plan (sections, line items, cadence, account, pull date, notes). Replaces the spreadsheet |
| **Transactions** | CSV import, automatic sorting by on-device rules, review list, splits, month-by-month history |
| **Balances** | Account balances over time (automatic from account-history files, manual for the rest), savings growth, net worth |
| **Mortgage** | Loan details, P&I + escrow history, extra-principal what-if, refinance break-even, market tracker |
| **Retirement** | FIRE calculator with saved scenarios and one pinned "Current plan" |
| **Goals** | The Rivian tool (faithful port, made live) plus a tracker of actual savings against its plan |

- **ID:** `budget`. **Display name:** "The Hoard" (the ID never changes).
- **Devices:** phone, tablet and computer browser. Every screen has to work at all three widths. Imports are easiest on a computer but must work on the phone (Files app picker).
- **Vault:** **yes, from day one.** Every record is encrypted on the device; the Sheet holds only `Payload` text. Exception: the public market-data tab (section 4.4).
- **Calendar feed:** yes. Recurring pull dates and annual/one-time charges are exposed in the standard feed format (date, title, app, color, tap-target).
- **Cross-app:** none at launch. Later: a Lists hook that adds an "Import budget statements" to-do (Lists isn't built yet). Until then, Budget shows its own "Last import: N days ago" badge. No notifications (charter).
- **Demo mode:** yes. Fake plan, fake balances and generated fake CSVs in both bank formats, in a separate on-device store, with **Clear demo data**.

---

## 2. Decisions and reasoning

| Decision | Reasoning |
|---|---|
| **One app, seven sections** (not separate apps) | Income, accounts and balances are shared. Separate apps would mean entering the same numbers in several places. |
| **Sorting runs on the device, by rules.** Claude never sees transactions. | Charter rule 2. Claude writes the rules engine and a starter rule set; the app learns from Isaac's corrections. |
| **The bank's own categories are ignored** (used only as a hint on the review screen) | Tested against a real export: the bank's categories were wrong too often (shoe store tagged Groceries, a festival's cashless vendors tagged Utilities, a warehouse club tagged Shopping). |
| **Two required files + one optional:** the spending export (all cards and accounts) plus the checking account-history export; optionally the savings account-history export | Least work for Isaac. The spending export covers spending across accounts; the history files supply paychecks, transfers and **balances** (they have a Balance column). |
| **The spending export is the only source of spending.** History files supply income, transfers, investment contributions and balances only | The same bill can appear in both files. One source avoids double counting. |
| **Savings is measured from balances, not a single account** | Bills are paid from the savings account, so its balance swings by thousands depending on the day. Saved this month = change in (checking + savings − card balance owed) + investment contributions. |
| **Months with no import show "no data", never "$0"** | Imports happen "whenever". A lazy quarter must not look like a frugal one. Coverage comes from each import's date range, not from whether transactions exist. |
| **Plan and income are effective-dated** | Changing a budget amount or a raise must not rewrite how past months compare. Each month is judged against the plan in force that month. |
| **Cadence per plan line:** monthly / annual (known month) / irregular with a yearly budget / one-time (dated) | Fixes prorated lumpy spending (airfare looking "over" every month you fly). Irregular lines are judged on year-to-date pace. Festival tickets become a one-time item instead of inflating Going out. |
| **A "Saving" section, separate from spending** | Automatic investment transfers were being counted as spending, which made the plan look like a monthly loss. Saving is gold, never red. |
| **Mortgage principal is counted toward net worth, not as consumption** | Part of each payment is equity. Overview shows the mortgage in spending (cash out), while Balances/net worth credits the principal. |
| **Fast food stays in Staples (food delivery counts as fast food); restaurants, bars, rides and events are Going out** | Isaac's split: fast food is utilitarian, going out is social and treating himself. |
| **Rides ask each time**, except airport rides (description contains "AIRPORT"), which go to Travel automatically | Isaac's rule: airport rides are travel, other rides are going out, and the app should ask when it sees a ride charge. |
| **Colors: grey background, red = spending, blue = money in, gold = savings, white = values you typed** (matching Golden Ratio) | Isaac's scheme. Plan amounts are typed, so the **plan target mark is white**; the actual is the colored bar, and a bar passing its mark gets an "over" label (red can't signal "over" because red already means spending). |
| **Rivian tool: same wording, layout and structure, made live** | Isaac's requirement: no verbiage or numbers change. Typed numbers on "What did it cost you" become formulas; each one is checked against its typed value at today's inputs (section 5.5). |
| **Market data is fetched by Apps Script on a timer, not by Claude** | The series are public and free (FRED: Freddie Mac weekly 30-year rate, 10-year Treasury, Fed funds). A deterministic fetch keeps working without Claude. Needs a charter addition (section 9). |
| **Personal values never ship in code.** Code has empty defaults; real values arrive through records | The repo is public. The starter plan, rules, account names and goal inputs are delivered as a one-time **seed file** imported while the vault is unlocked, kept outside the repo folder and deleted after import. |

---

## 3. Screens

### 3.1 Overview
- Month picker (swipe or arrows). Header numbers: **In** (blue), **Spent** (red), **Saved** (gold), plus coverage ("data through Oct 31").
- One row per section, expandable to lines: colored bar = actual, white mark = plan. Irregular lines show year-to-date against yearly budget with an "on pace / ahead / behind" label.
- 12-month chart: in / spent / saved bars. Lines: total cash (checking + savings − card owed), net worth.
- Badges: "Last import: N days ago", "N to review".

### 3.2 Plan
- **Income:** gross per year, per month, per check; taxes; benefit lines (each editable); take-home per check and per month. A check line compares planned take-home with paychecks actually seen in imports.
- **Sections:** House/Car, Saving, Subscriptions, Staples, Spending, One-time/Annual (renamable, reorderable, addable).
- **Line fields:** name, section, amount, cadence, account, pull date (text, e.g. "2nd–5th"), provider/notes, extra notes (long text). The mortgage line drills into P&I + escrow (section 3.5).
- Totals: monthly plan total, Saving total, plan In − Out. One-time/annual shown both as annual total and per-month equivalent.
- Every change asks for an **effective month** (default: this month).

### 3.3 Transactions
- **Import:** pick one or more CSVs. The app recognizes each format by its header row (section 4.3). Unknown format opens a column-mapping screen, saved as a new profile.
- **Import summary** before saving: rows read, new, duplicates skipped, pending skipped, refunds, transfers, sorted automatically, needs review, date range covered per account.
- **Review list:** each unsorted row shows description, amount, date, account and the bank's category as a hint. One tap assigns a line. After a manual assignment the app offers "Always put <merchant> here?" (creates a rule). "Ask" rules (rides) show the rule's choices as buttons.
- **Split:** divide one transaction across several lines (e.g. warehouse club: groceries + personal).
- **Browse:** by month, section, line, account; search; edit any assignment (rules don't retroactively change edited rows).

### 3.4 Balances
- Accounts list: checking, savings, credit card, brokerage, IRA/robo account, HSA, 401(k), mortgage (balance computed from amortization unless overridden).
- Checking and savings balances are filled automatically from history files (last balance of each day). Other accounts: manual monthly entry ("Update balances" screen, one field per account).
- Card balance owed = card charges since the last card payment (a card payment is recognized as a transfer), overridable.
- Charts: total cash, investments by account, net worth (optional home value).

### 3.5 Mortgage
- Loan: original amount, rate, term, start date, extra payments. P&I computed. Escrow history: effective-dated escrow amounts (taxes + insurance), so the Plan's mortgage line updates when escrow changes.
- Amortization: balance now, principal vs interest this month, payoff date.
- **Extra-principal what-if:** extra $/month → interest saved and payoff date, compared with the same money in a high-yield savings account at a chosen APY (after tax).
- **Refinance break-even:** closing costs, new rate, new term, planned sale date → monthly savings, months to break even, and the **break-even rate**: the highest rate that pays for itself before the sale date. Shown as a target line that drops as the sale date nears. Manual target rate also allowed.
- **Market tracker (round 5):** chart of your rate (flat), Freddie Mac 30-year average, 10-year Treasury, the spread (30-year − 10-year), and the **"10-year needed"** line = target rate − current spread (trailing 4-week average). Fed funds rate as context. Caveat on screen: the market average is not your quote (credit, loan-to-value and points move it). Time ranges: 1y, 5y, all.

### 3.6 Retirement
- **Inputs:** current age, retirement age, life expectancy, gross income, annual raise, inflation, pre- and post-retirement return, retirement spending **in today's dollars**, other income (Social Security estimate and start age, today's dollars), contributions per account (including employer match % and contribution % for a "new job" scenario).
- **Accounts by tax treatment:** traditional 401(k)/IRA (taxed on withdrawal, user-set effective rate), Roth (untaxed), taxable brokerage (gains portion taxed), HSA, cash. Starting balances can pull from Balances' latest values (switch).
- **Math in today's dollars** (real return = nominal − inflation), displayed both ways: "$X at 55 = $Y today".
- **Solve modes:** (a) given contributions, project balances and how long money lasts; (b) "retire at age A living like $S/yr today" → required nest egg and required monthly contribution; (c) given contributions and lifestyle → earliest retirement age.
- **Early-access check:** if retiring before 59½, flags the gap years that would need taxable/Roth/bridge money.
- **Bands:** conservative / expected / optimistic returns on the same chart. Randomized simulation is a later idea, not v1.
- **Scenarios:** save, rename, duplicate, delete; one pinned **Current plan**, opened by default.

### 3.7 Goals: Rivian tool
- Faithful port of the "Rivian Math and Future Projections" sheet and the "What did it cost you" sheet. The older third sheet (a hard-coded draft of the same math) is **not** ported.
- Every label, row, section and sentence keeps its wording. Generated sentences keep their exact templates with the numbers filled in live.
- Editable inputs = the sheet's blue assumption cells plus the salary goals, current income/take-home, down-payment cases, insurance, upfront costs, and the "What did it cost you" cost items (registration, tires, charging, maintenance) and return rates.
- Two formulas that hard-coded the goal salaries now reference the salary inputs (no change at current values).
- **Link to live budget income:** a switch, **off by default**, so nothing moves unless Isaac flips it.
- **Progress tracker:** planned savings curve (monthly contribution with HYSA growth, from the tool) vs actual balance of a chosen account or manual entries, with "ahead / behind by $X".

---

## 4. Data model

### 4.1 Tabs (all encrypted except `budget_market`)

| Tab | Holds | Notes |
|---|---|---|
| `budget_tx` (Sheet tab **`budget_txenc`**) | Transactions (one record per transaction or split part) | Largest tab, roughly 1,500 rows/year. Defined in B1, used from B2 |
| `budget_data` (Sheet tab **`budget_dataenc`**) | Everything else: income versions, plan lines, sections, accounts, rules, import batches, balance entries, mortgage, escrow versions, retirement scenarios, goal inputs and progress | Record type lives **inside** the encrypted payload |
| `budget_market` | Public market series (date, series, value) | Readable columns, written only by Apps Script (section 4.4) |

Envelope per charter: `Id, CreatedAt, UpdatedAt, SyncedAt, Deleted, SchemaVersion, Payload`.

**Real tab names (B1):** Grimoire's core names the encrypted twin of every collection `<collection>enc`, so the Sheet tabs are `budget_dataenc` and `budget_txenc`. A readable `budget_data` / `budget_tx` tab is only ever created if The Hoard is taken out of the Vault with the per-app switch. The charter's app index says `budget_tx`, `budget_data`; those are the collection names.

### 4.1b Record types (inside the encrypted payload, `{ Type, Data }`)
| Type | Data | Notes |
|---|---|---|
| `section` | `name, kind (spend / saving), order` | Not effective-dated: a rename applies to past months too |
| `linev` | `lineId, effective (yyyy-MM), name, sectionId, amount, cadence (monthly / annual / irregular / onetime), month (1–12, annual), date (yyyy-MM-dd, one-time), account (account id), pullDate (text), provider, notes, order, ended` | One record per **version** of a line. The version in force in a month is the latest `effective` not after it (tie: newest edit). `ended: true` stops the line from that month |
| `income` | `effective, grossYear, checksPerYear, lines: [{ name, kind (tax / benefit), perCheck }]` | One record per version. Take-home per check = gross / checks − all lines; per month = per check × checks / 12 |
| `account` | `name, kind, order, archived` | Kinds: checking, savings, card, brokerage, ira, hsa, k401, home, mortgage, otherAsset, otherDebt. Card, mortgage, otherDebt are owed (subtracted) |
| `bal` | `accountId, month (yyyy-MM), amount` | Manual balance. Owed amounts typed positive. A month with no entry carries the latest earlier one forward (never backward) |
| `rule` | see 4.5 | Read by the B2 rules engine. Rules learned in the app add `on: "desc"` (match the short description) |
| `goal` | as given | Stored by the seed import; read from B3. Several may exist (the B3 add-on seed adds the numbers that were written inside sentences, under the sheet name `extra`); they merge by cell, later records winning |
| `goalin` | `tool, values { "M!C5": n, … }, linkIncome, track { source (account / manual), accountId, start (yyyy-MM), baseline }` | The Goals screen's own settings and edits (B3). One per tool; new id `hx-goals-1` (neutral, because ids are readable in the Sheet). Edits win over the seed's numbers; "back to the sheet's number" deletes the edit |
| `goalbal` | `tool, month, amount` | A typed savings-tracker entry (B3). Newest edit for a month wins |
| `profile` | `name, kind (spend / hist), headerKey, map { field: header }, sign (type / negativeOut / positiveOut / debitCredit), dateFmt (mdy / dmy)` | A column mapping saved from the mapper (B2). Recognised by the exact header row |
| `acctmap` | `key, accountId` | Which app account a file's account text belongs to. Long digit runs are cut to `…1234` before saving; `accountId` "" = not one of my accounts |
| `batch` | `at, files [{ kind, rows }], ranges [{ kind, name, accounts, from, to }], summary` | One import. Coverage ("no data" vs actual) comes from the `spend` ranges |
| `retscen` | `name, ageNow, retireAge, lifeAge, salary, raise, inflation, retPre, retPost, cashRet, spread, spend, ssAmount, ssAge, tradTax, cgTax, extraTo, accounts [{ id, name, tax (trad / roth / taxable / hsa / cash), start, fromAccountId, basisPct, contribMode (amount / pct), contrib, match }]` | One retirement scenario (B4). Percents as fractions, money in today's dollars a year. Random ids |
| `retpin` | `scenarioId` | The pinned Current plan (B4). One record, fixed neutral id `hx-pin-1`; newest edit wins |
| `idkey` | `secret` | One record, fixed id `hx-idkey-v1` (4.2) |
| `loan` | `amount, rate (fraction), termMonths, start (yyyy-MM of the first payment), extras [{ id, month, amount, monthly }], accountId, lineId, followLine, saleDate, refi { closing, rate, termMonths, roll }, whatif { extra, apy, tax }, target { mode (auto / manual), rate }` | The mortgage (B5). One record, fixed neutral id `hx-loan-1`; newest edit wins |
| `escrow` | `effective (yyyy-MM), taxes, insurance, other` | One version of the monthly escrow (B5). In force from its month until the next version. Random ids |
| `bal` (automatic) | `accountId, month, amount, auto: true, asOf (yyyy-MM-dd)` | Month-end balance from a history file. Id = HMAC of `bal|account|month`. A typed `bal` for the same month wins |

**Transaction record** (collection `tx`, type `tx`): `v, date, amount (positive), dir (out / in), desc, orig, bankCat, account, src (spend / hist), cls (history: paycheck / transfer / other), kind, lineId, splits [{ lineId, amount }], status (auto / review / manual), ruleId, choices [lineId], note, batch, histOnly, at`. `kind`: spend, refund (subtracted from its line), income, transfer, ignore (hidden but kept, so a re-import can't bring it back), matched (a history row the spending export covers). **A split is stored inside its one transaction record** (`splits`), not as separate part records (B2 decision, 5.4).

### 4.2 Record ids
- **Transactions:** deterministic id = `t` + HMAC-SHA256 of `source | account | date | direction | amount | original description | occurrence-within-file`, cut to 24 characters. Re-importing an overlapping file meets the same records (they are skipped, never overwritten), and the id reveals nothing without the vault.
- **The HMAC secret** is derived once from the vault data key (AES-GCM of a fixed block under a fixed IV, then SHA-256) and **stored as the encrypted `idkey` record**. Two devices that import before syncing derive the same secret; a later re-key (new data key) does not change it, so old files still meet their records. Demo mode uses a fixed made-up secret.
- Everything else: random ids.

### 4.3 Import formats (headers only)
- **Spending export:** `Date, Description, Original Description, Amount, Type, Parent Category, Category, Account, Tags, Memo, Pending`. Amount positive; `Type` = Debit/Credit (Credit = refund, subtracted from its line); `Pending` TRUE rows skipped; `Original Description` is quoted and contains commas (real CSV parser required).
- **Account history:** `Account Number, Post Date, Check, Description, Debit, Credit, Status, Balance, Classification`. Debit and Credit are separate columns. `Classification` Paycheck → income; Transfer → transfer; anything else is matched against the spending export by amount and date (±3 days) and skipped if found, otherwise sent to review as "only in account history".
- Account names and numbers in the files map to app accounts through a mapping stored in `budget_data` (never in code).
- Dates are kept as `yyyy-MM-dd` text, parsed from `M/D/YYYY` without timezone conversion.

### 4.4 Market data (round B5, built)
- Apps Script time trigger, weekly (Fridays around 6 AM, `grimMarketTrigger`): fetch the public FRED CSV downloads (`fredgraph.csv?id=`, no API key) of **MORTGAGE30US** (Freddie Mac 30-year, weekly), **DGS10** (10-year Treasury, daily) and **DFF** (Fed funds effective, daily), and upsert into `budget_market` with the standard envelope. Public data only. The app reads it through the normal sync. Charter section 4 ("script-written public data tabs", v1.7) covers it.
- **One row per Freddie Mac week** (not one row per series and date): `Id` = `mk-<date>`, columns `Date, Mortgage30, Treasury10, FedFunds` (percent, as text). The 10-year and Fed funds values are the average of the daily values in the 7 days ending on the week's date. About 2,900 rows since 1971, 10 columns.
- Only rows whose values changed are rewritten (a revised week, the new week); unchanged weeks keep their `UpdatedAt` and `SyncedAt`, so devices download only what changed. All three series are fetched before anything is written; an error answer or one with under 100 rows writes nothing.
- The script takes the script lock, so a fetch never writes while a device syncs.
- Devices can pull the tab but never write it: the handler lists it as `readOnly` and the sync refuses records for it (or a `marketenc` twin) with `read_only_collection`.

### 4.5 Rules
Ordered list. A rule matches on original description (contains / pattern), optionally amount range, account, day-of-month window, or "first match each month" (used for a membership charge that shares a merchant with extra purchases). Action: assign a line, mark as transfer/income, or **ask** with 2–4 choices. Rules apply only to newly imported rows; manual edits always win.

**Rule record as the seed file writes it (B2 must read this shape; add fields, never rename):** `{ order, pattern, action, months?, amountMin?, amountMax?, firstEachMonth?, note? }`. `pattern` is a case-insensitive regular expression tested against Original Description. `action` is `{ type: "line", line: <lineId> }`, `{ type: "transfer" }` or `{ type: "ask", choices: [<lineId>, …] }`. `months` (1–12) and `amountMin`/`amountMax` narrow a rule (used to tell a once-a-year fee from the monthly charge at the same merchant). Lowest `order` that matches wins.

**Goal record from the seed (B3 reads it):** `{ tool: "rivian", source, cells: { "<sheet>!<cell>": { value, label, assumption } } }`: every typed number on the two ported Rivian sheets, keyed by cell (sheet names as the spreadsheet stores them, truncated at 31 characters), with the row label and whether it was a highlighted assumption cell. The B3 port maps its inputs and the typed "What did it cost you" figures from these.

---

## 4.6 Seed file format (B1)
`{ "format": "thehoard-seed", "v": 1, "records": [ { "id", "type", "data" } ] }`. Ids are fixed in the file, so importing twice adds nothing and never overwrites an edit. The whole file is checked before anything is written (bad id, repeated id, unknown type, or a record missing what it needs: nothing is imported, and the message names the record). Imported from **The Hoard settings** (gear) while unlocked; always writes real records, even in demo mode. `.gitignore` ignores `*hoard-seed*` and `*.seed.json` as a guard.

## 4.7 Device-only vs synced (charter section 7)
- **Device-only:** demo mode and its records (`grimoire:budget:demo`), the open section (`grimoire:budget:tab`).
- **Synced:** everything else (all records, encrypted).

## 5. Build rounds (one chat each)

| Round | Scope | Done when |
|---|---|---|
| **B1** | App shell, vault records, Plan (income, sections, lines, cadence, effective dates), Balances (manual), Overview (plan only), demo mode, seed import | Seed imported on phone; plan matches the spreadsheet; demo passes on phone, tablet, computer |
| **B2** | Imports (both formats + mapper), dedupe, transfers, refunds, rules engine, review list, splits, coverage/"no data", automatic balances, Overview plan vs actual | A demo quarter imports correctly; a real import reviewed on device. **Built 2026-11-23 (app 0.13.0); device checks passed 2026-11-23** |
| **B3** | Goals: Rivian port + progress tracker | Every typed number reproduced within rounding (or Isaac picked). **Built 2026-11-23 (app 0.14.0); device checks O1–O3 passed 2026-12-02** |
| **B4** | Retirement | Hand-checked scenarios match; save/pin works across devices. **Built and device-checked 2026-12-02 (app 0.15.0)** |
| **B5** | Mortgage (loan, escrow history, what-ifs, break-even) + market tab via Apps Script | Charter addition approved; chart shows real FRED history. **Built 2026-12-02 (app 0.16.0, backend 0.9.0); device checks R1–R4 to do** |

### 5.1 What B1 built (app 0.12.0, backend 0.8.0)
- **App shell:** tile "The Hoard" (Coins icon) with the Vault lock; seven section tabs (scroll sideways on the phone, centred row from 700 px); one month picker shared by all sections (tap the month name to jump back to this month); its own settings panel (gear). Transactions, Mortgage, Retirement and Goals show which round builds them.
- **Theme:** Golden Ratio's grey; red `#F0453F` spending, blue (Shrexy turquoise) `#2FD9C0` money in, gold `#E3B23C` saving, white `#F4F7F6` typed values.
- **Plan:** income card (take-home per month and per check in blue, gross per year/month/check, each tax and benefit), totals (average month and this month: In, Spending, Saving, In − Out), sections with their lines (typed amounts white; yearly/irregular/one-time lines also show the monthly average and what lands this month), add/edit/move/delete sections, add/edit/move/stop/delete lines, "Changes" history per line and for income. Every money change asks **Takes effect from** (default this month; a new line defaults to the month being viewed). A note warns when a later change still overrides the chosen month. Empty plan: one tap adds the six standard section names from this spec.
- **Balances (manual):** accounts (add, rename, kind, hide, delete only if unused), **Update balances** for the chosen month (one box per account; empty = carry the last value), Total cash / Investments / Net worth tiles, charts: total cash, net worth, investments by account.
- **Overview (plan only):** In / Spent / Saved for the month (planned), badges "Plan only" and "No imports yet", sections with a white plan mark and expandable lines (irregular lines show year-to-date plan against the yearly budget), 12 months of planned In / Spent / Saved bars, total cash and net worth lines from Balances.
- **Calendar feed:** `calendarFeed(records, fromMonth, toMonth)` in `plan.js` returns the standard items (`date, title, app, color, target`) for monthly pull dates (first number in the pull-date text, clamped to the month's last day), yearly charges (their month) and one-time charges (their date). Not shown anywhere yet; ready for a merged calendar.
- **Demo mode:** a made-up plan (a raise and a changed grocery amount four months ago, an irregular line, yearly and one-time charges) and 12 months of made-up balances, built relative to today, in the device-only demo store. **Clear demo data** touches only that store.
- **Seed import:** section 4.6.
- **Backend 0.8.0:** `Grim_App_budget.gs` (tabs `data`, `tx`; their `enc` twins allowed automatically) and one line in `Grim_Router.gs`. Nothing interprets app fields.

### 5.2 B1 decisions
| Decision | Reasoning |
|---|---|
| Plan lines and income are stored as **versions** (one record per change), not one record holding a list of versions | Two devices editing different months never overwrite each other; "newest edit wins" only decides between two edits of the **same** month |
| Line **order** is not effective-dated: moving a line rewrites `order` on every version of the lines involved | Order is layout, not money; asking for a month to reorder would be noise |
| Section names and kinds are not effective-dated | A rename is a label fix. Moving a line to another section is effective-dated (it is part of the line's version) |
| Saved = In − Spending (planned saving included in Saved); In − Out = In − Spending − planned saving | Matches the spec's "Saving is gold, never red" and the spreadsheet's in-vs-out line |
| Owed amounts (card, mortgage) are typed as positive numbers | That is how statements show them; the sign comes from the account kind |
| Total cash and net worth are **two charts**, not two lines on one | Net worth includes the home, so on one axis total cash flattens into a line along the bottom |
| Charts: thin bars and 2 px lines, one value axis, legend for 2+ series, tap a month for a readout in words | No value depends on color alone; works with touch |
| The settings-panel seed import, not a Settings > Vault import | The Vault's Import/Export is a whole-app backup format; the seed is a hand-built file with its own checks |

### 5.3 What B2 built (app 0.13.0, backend unchanged)
- **Transactions section:** Import CSV files (several at once, computer or phone Files picker); badges "Last import", "Data through", "N to review"; Sorting rules list (edit pattern or line, delete); review list; browse by month with section / account / search filters and "also show transfers and hidden".
- **Import flow:** files recognised by header (both built-in formats, then saved profiles) → column mapper for an unknown layout (kind, how money out is shown, date order, one select per field, live preview of the first rows, name) → new account names asked once (existing account, new checking / savings / card, or not mine) → summary with editable date range per file → Save (progress line) → done.
- **Rules engine** (`imports.js`): pattern (case-insensitive regex on Original Description; invalid regex read literally), `months`, `amountMin/Max`, `firstEachMonth` (seeded from stored rows), plus `account`, `days [from, to]` and `on: "desc"`; actions line / transfer / income / ignore / ask. Lowest `order` wins. Applied to new rows only.
- **History rows:** Paycheck → income; Transfer → transfer, unless a rule puts it on a line (an investment transfer onto a Saving line counts as saving; if it is also in the spending export it is skipped); anything else matched against spending rows (same amount and direction, ±3 days, one to one) and skipped if found, else review as "only in account history". A later spending import that explains a waiting history-only row marks it `matched`.
- **Review:** "ask" rows show their choices as buttons; others get a line picker; More… opens the editor (kind, line, split with a running "left to place", note). A manual sort offers **"Always put X here?"**: creates a rule on the short description placed before every other rule, and also sorts the other waiting rows with the same name (both directions).
- **Actuals** (`actuals.js`): per line, section, unsorted; refunds subtract; splits land on each line; Saving sections are gold and never spending. Coverage per month (none / partial through a date / full) from the batches' spending ranges; months with none are "no data". Year-to-date per line with "under pace / on pace / over pace" (±10%).
- **Overview:** actual In / Spent / Saved (with "plan $X" under each), section bars against white plan marks with an "over" label, line actuals, irregular lines' YTD pace, "Not sorted yet" row, 12-month actual chart (gaps for months not imported) above the plan chart, balance charts using automatic and derived balances.
- **Saved:** change in (checking + savings − card owed) + money on Saving lines when every checking and savings account has a balance at both month ends; otherwise In − Spent, labelled "in − spent (no balances)".
- **Balances:** automatic month-end checking/savings balances from history files (newest-first or oldest-first files both handled); card owed derived from charges since the last payment (a transfer into the card account) once one is seen; a typed balance for the month wins; the source is shown under each amount.
- **Plan:** income card shows paychecks seen in imports for the month against the planned take-home per check.
- **Demo:** "Import a made-up quarter" (demo mode) generates three fake files for the last three full months and adds demo rules and account mappings if an older demo store lacks them. Demo checking, savings and card balances for those months come from the files.
- **Store:** `putBatch` writes many records one by one (each saved on the device at once) with one screen update and a re-read at the end.
- `.gitignore` ignores `*.csv`.

## 5.4 B2 decisions
| Decision | Reasoning |
|---|---|
| The HMAC secret is derived from the vault key **and then stored** as an encrypted record, not re-derived each time | Re-deriving would change every id after a re-key (lost-device plan), so re-importing an old file would duplicate it. Stored once, re-key re-encrypts it like any record |
| Splits live inside the transaction record (`splits`), not as separate part records | Keeps the one deterministic id per bank row, so a re-import still meets it; a split is edited as one thing |
| Existing transactions are never overwritten by an import (a matching id is skipped, not upserted) | Manual edits always win; the bank row itself doesn't change |
| Remove = hide (`kind: ignore`), no delete button | A deleted record would come back on the next import of an overlapping file |
| The import's date range per file is editable, prefilled from the rows (snapped to the 1st if the first row is in days 1–5, to the month's end if the last row is in its last 5 days) | Coverage must come from what the export covered, not from rows; a quiet first day shouldn't make a month "partial" |
| History rows that a rule puts on a line are checked against the spending export too | An investment transfer that also shows in the spending export would otherwise count twice |
| Money-in history rows that aren't paychecks or transfers (interest, deposits) go to review as provisional refunds; the summary doesn't count them as refunds | Only Isaac knows whether they are income, a refund or a transfer |
| "Always put X here?" makes a rule on the **short** description, ordered before all rules | Matches what Isaac sees on screen; a merchant sorted by hand should beat a broad starter pattern |
| Pace labels "under / on / over pace" (±10%) instead of "ahead / behind" | "Ahead" is ambiguous for spending |
| The 12-month actual chart's third bar is In − Spent | Balance-based saved needs balances for every month; the tile uses balances when it can |
| Automatic balances show in plain ink, typed ones in white | White means typed; gold already means saving |

### 5.6 What B3 built (app 0.14.0, backend unchanged)
- **Goals section** with three views: **Rivian Math**, **What did it cost you**, **Progress** (the open view is device-only, `grimoire:budget:goalview`).
- **Rivian Math:** both sheet tabs' structure in sheet order: goals block, the two salary breakdowns, the five down-payment scenarios × two prices (one table each), the generated sentences, Assumptions, tax calc, HYSA, both year-by-year tables (scroll sideways on the phone), minimum salary. Every typed cell is a white underlined number: tap → editor with the sheet's value and **Back to the sheet's number**. Percent inputs are typed as percents. Colors: blue = take-home, red = taxes, spending and car costs, gold = 401K and Rivian savings, white = typed.
- **Engine** (`rivian.js`, pure): inputs keyed by cell (`M!` main tab, `W!` "What did it cost you", `X!` numbers that lived inside sentences); formulas carry the sheet's cell names in comments; Excel `PMT`, `FV` and `TEXT(x,"$#,##0")` rounding (half away from zero) reproduced. A missing input shows "–", never a guess. Sentences in `rivianText.js`, word for word, numbers filled live; labels that named a goal salary or price carry it live (`{C5k}`), so no figure is in the code.
- **What did it cost you as formulas:** savings = monthly Rivian savings × months saving; Miata = sale value; upfront, loan (× term), insurance (× term) from the first-price "half the raise + Miata" scenario; running costs typed. **Invested instead:** the same money on the same schedule (savings monthly while saving; Miata + upfront in the purchase month; loan + insurance monthly for the term; running costs spread evenly from purchase to the end), deposits at month end, yearly return compounded monthly ((1+r)^(1/12)), valued at the end of 2033 (month 84). **Untouched:** grows at the second row's return; today's dollars deflate at the inflation assumption over 7 + N years (2026 base); income = 4% rule; Age 65 uses age in 2026. **Formula check** card compares each formula with the typed number from the seed.
- **Use my Plan's income** switch (off by default): Current = Plan gross per year, Take home = Plan take-home per year, for this month. Linked values show turquoise; the tool's own values are kept for when it is turned off.
- **Progress:** planned = monthly Rivian savings at the after-tax HYSA rate from the start month (default Jan 2027) for the months saving; actual = an account's month-end balance (typed, imported or derived) minus a baseline, or typed monthly entries. "Ahead / Behind by $X" for the latest month with a number; chart: planned white (a target), actual gold.
- **Demo:** made-up Rivian numbers (public 2026 tax figures), "typed" check figures generated as the live values rounded to $100, five months of typed progress.
- **B3 add-on seed** (one goal record, outside the repo) carries the numbers that were inside sentences.

### 5.7 B3 decisions
| Decision | Reasoning |
|---|---|
| Checked outside the repo against the real sheet: all 191 calculated cells on the main tab identical; 31 of 33 sentences identical | The other two differ only by rounding (a cent-level figure shown whole; a thousands figure rounding up), both under 1% |
| The schedule for "invested instead" was fitted to the typed table (max 0.3% off) | The sheet's figures had no formula; this was the only schedule tried that matched all three rows within 1% |
| Isaac chose formulas for the three untouched-table cells that landed 1–2% off his typed values | Keeps the whole table live and consistent |
| Sheet wording lives in the code (Isaac's choice); every number arrives in records | Simplest, works without extra files; the public repo shows sentences, never figures |
| The two unlabeled side calculations on the main tab were not ported | Scratch cells with typed numbers and no label |
| Settings record id is neutral (`hx-goals-1`) | Record ids are readable in the Sheet's Id column |
| "Behind" is white, not red; the formula check flags >1% with bold, not red | Red means spending |

### 5.8 What B4 built (app 0.15.0, backend unchanged)
- **Retirement section** (`Retirement.jsx`, inputs in `RetInputs.jsx`, records in `retscen.js`, math in `retire.js`, pure).
- **Scenario bar:** pick a scenario (the pinned one says "(Current plan)"), Make this my Current plan, Rename, Duplicate, New, Delete (deleting the pinned one leaves nothing pinned). Opening the section always shows the Current plan. The first scenario is pinned automatically. The mode (Project / Target / Earliest age) is device-only (`grimoire:budget:retmode`).
- **New scenario:** investment accounts from Balances (401(k) and IRA → traditional, brokerage → brokerage, HSA → HSA; linked so their starting balance follows Balances) and this month's gross pay from the Plan. Ages and spending start empty; the screen names what is missing.
- **Math:** one step per year of age. Before retiring: grow, then that year's contributions (end of year). From retiring: that year's spending comes out at the start of the year, then the rest grows. Money must last through the year before life expectancy. Real returns = (1 + nominal) / (1 + inflation) − 1. Contributions: $ a year (keeps pace with inflation) or % of pay (grows with real raises); employer match as % of pay. Social Security (today's dollars) lowers what must come out from its start age.
- **Taxes:** spending is after tax. Traditional withdrawals grossed up at the effective rate; brokerage taxed on the gains share at the capital-gains rate, with cost basis tracked in nominal dollars (so it shrinks in today's dollars); Roth, HSA, cash untaxed.
- **Withdrawal order:** cash, brokerage, traditional, Roth, HSA. Traditional, Roth and HSA count as locked through age 59; years that draw on them are the **Before 59½** gap (amount and years), with bridge options listed (Roth contributions, rule of 55, 72(t), conversion ladder).
- **Target mode:** finds, by bisection, the extra yearly contribution (today's dollars, into the account picked under "extra savings go to") that leaves exactly $0 at life expectancy; shows the nest egg needed, what current contributions reach, and "$X a month more / less" (or "Enough already"). **Earliest age:** the first retirement age whose money lasts. All three modes also give the conservative and optimistic answers (returns ± the bands setting).
- **Chart:** total saved by age (today's dollars), three lines: conservative (dim), expected (gold), optimistic (grey); tap an age for a readout. `Chart.jsx` gained optional `label` and `hint` props (month charts unchanged).
- **Year-by-year table** (folded): saved at start, put in, taken out, tax, and the same balance in that year's dollars.
- **Editing:** every input box is white (typed). Results follow while typing; the scenario saves when the box is left. Accounts are edited in a panel with Save.
- **Demo:** two made-up scenarios ("Demo plan", pinned, and "Demo: retire at 50") using the demo Balances accounts plus a typed demo 401(k).

### 5.9 B4 decisions
| Decision | Reasoning |
|---|---|
| Exact real return (1+n)/(1+i)−1, not n − i as the spec said | n − i overstates growth (about 0.2 points a year at 7% and 3%), which compounds into a noticeably rosier plan over 30 years |
| Yearly steps; deposits at year end, withdrawals at year start | Matches the standard annuity formulas, so every result can be hand-checked; both choices lean conservative |
| Spending is after tax and grossed up per account | Matches "live like $X today"; the tax mix is the point of a holistic calculator |
| Gap years still draw on locked accounts, but are flagged with the amount | Shows the size of the bridge needed instead of declaring the plan failed; how to bridge is Isaac's choice |
| Pin id `hx-pin-1` (not `hx-retpin-1`) | Record ids are readable in the Sheet; the shorter id says nothing about retirement |
| Saved-but-not-yet-reloaded scenario is held on screen (pending) | Leaving two boxes quickly would otherwise let the second save start from the older record and undo the first |
| Not modelled in v1: RMDs, tax on Social Security, state tax, contribution limits, randomized simulation | Keeps v1 hand-checkable; noted on screen under the year table |

### 5.10 B4 hand checks (fake numbers; also in the tests and the bundle check)
One Roth account, $100,000, age 40, retire at 50, plan to 60, 0% inflation, 7% before and after: **$196,715** at 50 (100,000 × 1.07¹⁰). Living like $28,000 needs **$210,427** (28,000 × (1 − 1.07⁻¹⁰) / 0.07 × 1.07); the gap closes with **$992.40 a year = $83 a month** more; it runs out at 59 without it; earliest age **51**. Traditional at 20% tax: $20,000 to spend = $25,000 out a year.

### 5.11 What B5 built (app 0.16.0, backend 0.9.0)
- **Mortgage section** (`Mortgage.jsx`; editors `MortEdit.jsx`; what-ifs `MortTools.jsx`; market `Market.jsx` + `MarketChart.jsx`; maths `mortgage.js`, pure). Uses the shared month picker.
- **Your loan:** original amount, rate, term, first payment month, planned sale (optional), which Balances account it fills and which Plan line it pays. Shows P&I, payoff month (with extra payments) and the links.
- **This month:** owed at month end, principal (with extra) and interest, payment breakdown (P&I, escrow with taxes / insurance / other, total), principal paid so far. Before the first payment it says so.
- **Amortization:** interest on the balance each month, rounded to the cent (as lenders do); the term's last payment takes the rounding cents, so a 30-year loan is exactly 360 payments. Extra principal: one-off or every month from a month on.
- **Escrow history:** effective-dated versions ("Escrow changed"); each month uses the version in force.
- **Plan line follows the loan** (switch in Edit loan, on by default when a line is picked): from the first payment on, the line's amount is P&I + escrow for that month, so an escrow change moves the plan (and Overview) from its month on. Before the first payment, or with the switch off, the typed amount is used. Plan shows "P&I + escrow, from Mortgage" under the amount (not white: it is calculated). Applied in `plan.js` `linesAt`, cached per records list.
- **Balances:** the linked account's balance comes from the schedule (shown "from the loan schedule") in every month without a typed balance; a typed balance wins for that month only. The month before the first payment owes the full amount; earlier months have none.
- **Extra principal what-if:** extra $/month from next month (after the month being viewed) → interest saved, payoff month, and a fair comparison with a high-yield savings account (APY, tax rate): both ways spend the same cash each month until the planned sale (or the payoff without extra); savings deposits at month end, monthly compounding. Says which comes out ahead and by how much, and the savings APY that would tie.
- **Refinance break-even:** closing costs, new rate, new term, roll costs in or pay cash; refinancing at the end of the month being viewed, compared through the planned sale (or the end of the current loan): new payment, monthly saving, months to pay back the closing costs (costs ÷ saving), net saved or lost (payments + still owed at the sale + cash costs), and the **break-even rate** (highest new rate with net ≥ 0, by bisection), plus what it would be a year later.
- **Market tracker:** latest week's 30-year average, 10-year, spread (4-week average), target, 10-year needed, how far the 10-year still has to fall, Fed funds; as-of date with a staleness note after 13 days; ranges 1 year / 5 years / All (All thinned to about 320 points). Two charts: **Rates** (your rate solid white, target dashed white, 30-year blue, 10-year magenta, Fed funds grey) and **What the 10-year needs to do** (10-year, 10-year needed dashed white, spread green). Colors from the dataviz validator (blue / magenta / green pass every check on the dark card); white = typed lines; legends and dashes so nothing depends on color alone. Caveat that the average is not a quote.
- **Target rate:** the break-even rate for refinancing in that month (so the line drops as the sale nears), or a typed rate.
- **Core:** a collection can be declared `publicData: true` (`vaultData.js`): readable, no encrypted twin, never moved in or out of the Vault, exported, imported or re-keyed, not blocked by a locked Vault, and the app gets a read-only handle (`publicCollection(app, name)`: list, get). The Hoard's `market` collection uses it.
- **Backend 0.9.0:** new `Grim_Market.gs` (fetch, weekly rows, upsert, `grimMarketFetchNow`, `grimMarketTrigger`, `grimInstallMarketWeekly`); `Grim_App_budget.gs` lists `market` as a tab and as `readOnly`; `Grim_Core.gs` refuses device writes to read-only tabs. Script Property `GRIMOIRE_MARKET_LAST` records the last run (time, weeks, rows written, latest week). Needs the "connect to an external service" permission once.
- **Demo:** a made-up loan ($230,000, 6.5%, 30 years, first payment 30 months ago, one $2,000 extra, two escrow versions, sale in 4½ years, refinance and what-if inputs) linked to the demo Mortgage account and mortgage line, and six years of made-up weekly market data (generated, never stored). An older demo store gets a **Use a made-up loan** button.

### 5.12 B5 decisions
| Decision | Reasoning |
|---|---|
| One market row per week with three value columns, not one row per series and date | A third of the rows (about 2,900 instead of 8,700) for the first download on the phone; every chart needs the three values for the same week anyway. Adding a series later = adding a column (additive) |
| Daily series reduced to weekly averages in the script | The daily 10-year since 1962 and Fed funds since 1954 would be tens of thousands of rows nobody charts; weekly matches the 30-year series the spread is measured against |
| Public collections are a core feature (`publicData`), not a Hoard workaround | The Hoard is in the Vault; its normal collections are always encrypted. A public, script-written tab must stay readable, and must never be swept into a Vault move, export or re-key |
| The backend refuses device writes to the market tab | Charter: the script is the only writer of a public data tab |
| Refinance compared in undiscounted dollars through the sale | Simple and checkable by hand over a few years; a lower payment with a longer new term is penalised correctly because what is still owed at the sale counts |
| Break-even rate = highest new rate with net ≥ 0 by the sale | It is the honest "rate that pays for itself", including the term reset, not just costs ÷ monthly saving (that figure is shown too) |
| Extra-principal comparison spends the same cash both ways; after payoff the whole payment goes to savings | Otherwise the prepay side would look better or worse only because it spent less |
| Plan line follows P&I + escrow, not extra principal | Extra principal is a choice, not the bill; it shows in the Mortgage section and Balances |
| Escrow is monthly amounts in three parts (taxes, insurance, other) | Matches an escrow statement; other covers mortgage insurance |
| Loan record id `hx-loan-1`; escrow ids random | Ids are readable in the Sheet |

### 5.13 B5 hand checks (fake numbers; also in the tests and the bundle check)
$200,000 at 6% for 30 years: payment = 200,000 × 0.005 / (1 − 1.005⁻³⁶⁰) = **$1,199.10**. First month: interest **$1,000.00**, principal **$199.10**, owed **$199,800.90**. After 12 payments: 200,000 × 1.005¹² − 1,199.10 × (1.005¹² − 1) / 0.005 = **$197,543.99**. With escrow $300 taxes + $100 insurance the payment is **$1,599.10**. Refinancing at the same rate, no costs, same months left: net **$0**. At the savings APY of ((1 + 0.06/12)¹² − 1) / (1 − tax), prepaying and saving tie.

## 5.5 Rivian formula check (B3)
For each typed number on "What did it cost you" (all-in total, invested-instead table, untouched-years table, per-month figure), build the formula, compute at current inputs, and compare. Within ~1%: keep the formula. Further off: show Isaac both and he picks. **Done in B3 (5.6, 5.7); the in-app Formula check card repeats it against the seed's typed numbers.**

---

## 6. Ideas rejected
- **Claude sorting transactions or plugged into the app:** violates charter rule 2. Replaced by on-device rules + starter rule set.
- **Using the bank's categories:** too often wrong (section 2).
- **Measuring savings from the savings account balance alone:** bills are paid from it, so it swings.
- **Prorating every lumpy cost monthly:** replaced by cadence.
- **Two independent "goal lines" for 10-year yield and spread:** they trade off against each other; one "10-year needed" line is the honest version.
- **Rate-drop alerts:** no notifications (charter).
- **Bank connections:** never (charter).
- **A FRED API key:** the public CSV download needs none; a key would be one more secret in Script Properties for no gain (B5).
- **One market row per series and date:** three times the rows for the same charts (B5, 5.12).

## 7. Gotchas and open questions
- **B1:** a hidden (closed) account keeps counting its last balance in net worth, carried forward. Enter 0 as its balance in the month it closed (the editor says so).
- **B1:** a month with no balance entries for any account shows "–", not $0.
- **B1:** the demo is regenerated relative to today only when demo mode is turned on with an empty demo store; after Clear demo data the next demo starts fresh.
- The card balance owed is derived (charges since last card payment). Mid-cycle snapshots may be off until the next payment posts; manual override exists. It is only derived once a card payment has been imported **in the spending export** (as money in on the card, sorted as a transfer). If card payments only appear in the checking history, keep typing the card balance.
- **B2:** two identical charges on the same day (same amount and description) are both kept (occurrence in the file). If two overlapping files cut such a day differently, an extra copy can appear; hide it.
- **B2:** a history row is matched to a spending row by amount and ±3 days only. Two different same-amount charges a few days apart can pair up wrongly; the review list and browse show everything, so a wrong pairing shows as a missing row.
- **B2:** a fresh device that imports before the `idkey` record has synced down, after a re-key, would make different ids (duplicates). Sync once before importing on a new device.
- **B2:** months inside a file's date range with no rows count as $0 spent, by design. Adjust the range in the summary if the export covered less.
- The spending export might include card payments or transfers in some months (October had none). Rules must recognize them as transfers.
- Accounts without exports (brokerage, robo account, HSA, 401(k)) depend on manual monthly balances.
- **B3:** the Goals settings are one record, so editing two different Rivian inputs on two devices before they sync keeps only the newer device's set. Edit on one device at a time.
- **B3:** "invested instead" always values at the end of 2033 (month 84), as the sheet's wording says; if months saving + loan term run past that, the horizon stretches to cover them but the wording still says 2033.
- **B3:** the years in the wording (2027–2029, 2033) are the sheet's and do not move with the months-saving input.
- **Pre-existing (B1 seed), found in B3:** the B1 seed file gave records readable ids (e.g. `seed-line-<name>`, `seed-goal-<tool>`), and record ids are readable in the Sheet's Id column, so line names show there in plain text even though every Payload is encrypted. Fix in a later round: re-save those records under random ids (and mark the old ones deleted).
- **B4:** a scenario is one record, so editing two different inputs of the same scenario on two devices before they sync keeps only the newer device's version. Edit on one device at a time.
- **B4:** the "% of pay" contributions and the match use the scenario's own gross pay box, not the Plan (the Plan's pay only fills it in when a scenario is created).
- **B4:** HSA money is treated as tax-free (used for medical bills). Non-medical HSA withdrawals before 65 carry a penalty; after 65 they are taxed like a traditional IRA.
- **B5:** the loan is one record, so editing two different loan inputs on two devices before they sync keeps only the newer device's version. Edit on one device at a time.
- **B5:** with the Plan line following the loan, the Plan's own amount for that line is ignored from the first payment on (it is kept and comes back if the switch is turned off).
- **B5:** after payoff the followed Plan line is escrow only (taxes and insurance continue); end the line or change escrow when that day comes.
- **B5:** the target line on the market chart uses today's refinance inputs and sale date for every past month (it shows what the target would have been with today's numbers).
- **B5:** the 30-year average is a national survey average, not a quote; the "10-year needed" line inherits that caveat.
- **B5:** FRED revises recent weeks occasionally; the weekly run rewrites only those rows. If FRED changes its CSV layout, the run fails without writing (Executions shows the reason) and the app shows the as-of date going stale.
- **B5:** not modelled: ARMs, PMI removal at 20% equity (type it as an escrow change), points, mortgage interest deduction, discounting.
- **Open:** real loan details are entered by Isaac in the app (device check R4). Optional monthly market brief written by Claude as a separate doc (public data only): not built; Isaac's call.
