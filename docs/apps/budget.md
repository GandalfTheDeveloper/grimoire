# The Hoard — budget app spec (`budget`)

> **Status: approved by Isaac 2026-11-23 (charter v1.7). Round B1 built 2026-11-23 (app 0.12.0, backend 0.8.0). Round B2 (imports) built 2026-11-23 (app 0.13.0, backend unchanged at 0.8.0); device checks N1–N3 passed 2026-11-23, including a real import. Round B3 (Goals) built 2026-11-23 (app 0.14.0, backend unchanged at 0.8.0); device checks O1–O3 passed 2026-12-02, including Isaac's real Rivian numbers. Round B4 (Retirement) built 2026-12-02 (app 0.15.0, backend unchanged at 0.8.1) and passed device checks Q1–Q3 2026-12-02. Round B5 (Mortgage + market data) built 2026-12-02 (app 0.16.0, backend 0.9.0); follow-ups 0.16.1 and 0.16.2 the same day after Isaac's first look (refinance "rate I need" and savings by the sale, market labels, date chips, pinch-zoom); device checks R1–R4 to do.**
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
- **Refinance: what rate do I need?** (redesigned in 0.16.1) Inputs: what the refinance costs (closing costs, points, fees), **break even by** (a month; starts at the planned sale, and changing it here does not change the loan's sale date), new term, roll the costs in or pay cash. Refinancing at the end of the month being viewed, it answers with **the rate you need**: the highest new rate at which you are even ($0) on that date (bisection). A table shows that rate and 0.25 / 0.50 / 1.00 points lower (plus the rate being checked): monthly saving (old P&I − new P&I), the month it breaks even, and saved or lost by the date. "Check a rate" (a quote; empty = this week's 30-year average) gives the same three numbers in full, plus the new payment, and what the rate needed would be a year later. No cost typed = no rate (see 5.12).
  - **Saved by the date** = (old payments − new payments) + (old balance − new balance) − costs paid in cash. With costs paid in cash that equals the interest saved − the costs.
  - **Saved by the sale (0.16.2):** the same refinance run on to the planned sale (from Edit loan), whatever month it has to break even by. Shown under the "You need" sentence ("At that rate, by the sale in … you would save $…"), as the table's last column (headed with the sale month), and as an extra line when checking a rate. The table's **Breaks even** column also runs to the sale. Without a planned sale the card says to set one; with the break-even month equal to the sale it explains the result is about $0 and suggests an earlier month. Isaac's use: break even well before the sale (about half the time to it) and read what the refinance leaves him with by selling.
  - **Breaks even** = the first month that total reaches $0, i.e. the month the interest saved adds up to the cost. Not costs ÷ monthly saving: a fresh 30-year loan's lower payment is partly slower principal paydown, which is not a saving.
- **Market tracker:** latest week's 30-year mortgage average, 10-year Treasury yield, spread (4-week average), target, 10-year Treasury yield needed, how far the 10-year still has to fall, Fed funds; as-of date with a staleness note after 13 days. Two charts: **Rates** (your rate solid white, target dashed white, 30-year blue, 10-year Treasury magenta, Fed funds grey) and **What the 10-year Treasury yield needs to do** (10-year Treasury yield, 10-year Treasury needed dashed white, spread green), with a sentence under its title and a paragraph below explaining the spread (0.16.1).
- **Date window (0.16.1):** one horizontally scrolling row of buttons 1M–11M, 1Y, 5Y, All (the choice is remembered on the device). Pinch with two fingers to zoom the dates in or out around the fingers, drag sideways to move in time, tap for a week's numbers; vertical swipes still scroll the page (`touch-action: pan-y`). Computer: drag, trackpad pinch or Ctrl + wheel, hover. Both charts share one window; zooming out past the chosen range goes into older history; at least 4 weeks shown; a window wider than about 320 weeks is thinned. After a zoom a **Back to …** button returns to the chosen range. The window is kept as dates, so a sync does not move it. Colors from the dataviz validator (blue / magenta / green pass every check on the dark card); white = typed lines; legends and dashes so nothing depends on color alone. Caveat that the average is not a quote.
- **Target rate:** the rate you need for refinancing in that month, with the refinance card's cost, term and date (so the line drops as the date nears), or a typed rate. No cost typed = no automatic target.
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
| Rate you need = highest new rate with saved ≥ $0 on the date | It is the honest "rate that pays for itself", including the term reset |
| 0.16.1: the refinance card needs a cost before it gives a rate | Isaac's first look: with the cost box empty (counted as $0) it said a rate a hair under his current one (6.611% vs 6.625%) "pays off". That is mathematically right with $0 costs (the only thing to make up is the slower paydown of a fresh loan) but useless; the question is always "what rate earns back THIS cost by THIS date" |
| 0.16.1: break-even month = interest saved reaches the cost (not costs ÷ monthly saving) | The payment drop on a fresh 30-year loan is partly slower principal paydown; counting it as a saving overstates the refinance. The table shows monthly saving as well, labelled as payment difference |
| 0.16.1: the refinance card has its own "break even by" month (default the planned sale) | Isaac wants to enter the date in the tool; changing it there does not move the loan's sale date |
| 0.16.1: a ladder of rates (needed, −0.25, −0.50, −1.00) instead of one number | At exactly the needed rate the saving by the date is $0 by definition; the table shows what each step lower would save |
| 0.16.3: home-screen icon = charcoal treasure chest with a crown on a pile of gold ("J3", `icon.svg`) | Isaac's pick from 12 drafts (coin heaps, stacks, wooden, gold, outline, domed and rayed chests, J in brown and three greys): "my hoard of gold"; clip-art style in The Hoard's gold on its grey, shown on the tile like the Golden Ratio icon. Gold lines on a near-black chest read clearly at 36 px |
| 0.16.2: savings measured to the planned sale, separate from the break-even month | Isaac: with the last column ending at the break-even month it was always about $0 for the rate he needs; the useful number is what is left by the time he sells |
| 0.16.1: dates by chips + pinch / drag, both charts in step | Isaac asked for 1–11 months and pinch-zoom. One window for both charts keeps them comparable week for week |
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
- **0.16.1:** the "you need" row shows a few dollars saved rather than exactly $0: the rate is rounded down to 0.001 percentage points.
- **0.16.1:** pinch-zoom relies on the browser handing two-finger gestures to the chart (`touch-action: pan-y`); tested with simulated touch in Chromium, to be confirmed on the iPhone and the tablet (R2 step 8).
- **B5:** the target line on the market chart uses today's refinance inputs and date for every past month (it shows what the target would have been with today's numbers).
- **B5:** the 30-year average is a national survey average, not a quote; the "10-year needed" line inherits that caveat.
- **B5:** FRED revises recent weeks occasionally; the weekly run rewrites only those rows. If FRED changes its CSV layout, the run fails without writing (Executions shows the reason) and the app shows the as-of date going stale.
- **B5:** not modelled: ARMs, PMI removal at 20% equity (type it as an escrow change), points, mortgage interest deduction, discounting.
- **Open:** real loan details are entered by Isaac in the app (device check R4). Optional monthly market brief written by Claude as a separate doc (public data only): not built; Isaac's call.
