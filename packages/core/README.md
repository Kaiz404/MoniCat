# @repo/core

Pure domain rules the phone app and the web app share, as plain functions over plain data. Raw TypeScript with no build step: Metro reads it directly, and Next.js through `transpilePackages`. The rules for writing code here are in `.cursor/rules/shared-core.mdc`.

## Modules

Each line names what a module owns and its main entry points. Read the module for the rest.

| Module | Owns |
| --- | --- |
| `src/account-fields.ts` | What the sign-in and create-account forms check before Supabase (`looksLikeEmail`, `MIN_PASSWORD_LENGTH`) |
| `src/backup/` | The MoniCat export format (`buildMoniExport`), CSV and byte decoding, reading any CSV (`readImportRows`), sorting a chosen file (`readImportFile`) and planning an import (`planImport`, `previewRows`) |
| `src/calendar.ts` | `createCalendar(zone)`: day keys, month keys and wall times in one IANA zone; zone-free day and month arithmetic (`addDays`, `daysBetween`) |
| `src/capture/` | What Moni makes of a capture: routine detection (`matchRoutine`), the occurred-at date, Type it's draft (`draftFromExtraction`), the money words in a spoken sentence (`spoken.ts`), a receipt's matching payment (`alertForReceipt`), and category suggestions (`guessCategory`, `suggestedFirst`) |
| `src/chart-range.ts` | The chart ranges (1M, 7D, 30D, 90D, 1Y, All) and where each starts |
| `src/charts/` | Chart geometry both apps draw: Spent by category bars (`categoryBarChart`), the rings hero (`heroRings`), the category ring (`ringSegments`, `spentCentre`), balance charts, and the scrub-hold-clear pick (`heldPick`) |
| `src/chat/` | What Moni chat sends and shows: the gateway snapshot (`buildChatSnapshot`), answer cards (`pickAnswerCard`, `pickViewAnswerCard`), routing a message (`resolveRoute`), budget suggestion steps (`budgetReply`), the web's category draft (`draftCategoryChange`), Moni's fixed lines (`replies.ts`: `failureLine`, `recordedLine`) |
| `src/chat/agent/` | Agentic Ask Moni: the tool registry (`AGENT_TOOLS`, `agentToolsJson`) and the bounded loop over `/v1/chat/step` (`runAgentTurn`) |
| `src/collections.ts` | The order of machine strings (`compareKeys`, `newestFirst`; `localeCompare` is for words a person reads) and `groupBy` |
| `src/currencies.ts` | Every active ISO 4217 currency with its name, symbol and decimals (`CURRENCIES`, `currencyInfo`); generates the gateway's `currencies.json` (`pnpm --filter @repo/core gen:currencies`) |
| `src/currency-region.ts` | A first wallet's currency from the locale and time zone (`suggestedCurrency`; `deviceCurrency` falls back to US dollars) |
| `src/debt-words.ts` | The words for each side of a debt (`SIDE_WORDS`) |
| `src/error-text.ts` | What both apps send to Sentry: `scrubErrorText` (numbers, quoted strings and value tuples removed), `scrubUrl` (no query or fragment), `exceptionMatches` (an app's noise patterns) |
| `src/form-changes.ts` | `formChanged` and `DISCARD_CHANGES`: whether a form changed, and the words of the ask before leaving it |
| `src/glossary.ts` | The words `docs/redesign/glossary.md` fixes: money (`axisMoney` for axes only), typed amounts (`parseTypedAmount`, `currencyDecimals`), day labels, due phrases, month names, chart ticks, the 12-hour clock (`clockTime`), `andList`, and counts of a noun (`plural`, `pluralGrouped`) |
| `src/guide-bar.ts` | `guideBar`: the onboarding guide bar's words, button and glow for each step and screen |
| `src/habit.ts` | The daily habit: days shown up (`habitDays`), the chain (`habitChain`), the evening notification ladder (`eveningPlan`), one-tap guesses (`habitGuesses`) |
| `src/ledger.ts` | What a row means: spending, income and cash flow, `spendOf` (your share of a split bill), the effect on a wallet's balance, a debt's totals, `repaymentMinor` |
| `src/money-month/` | One user's month: `moneyLedger` and `buildMoneyMonth` (spend, even pace, bills and debts due, what is left, the sentences), recurring detection (`detectRecurring`), `nextDays`, the Budget calendar, `spendByMonth` |
| `src/onboarding.ts` | Where onboarding resumes (`onboardingResumePoint`) and the guide's step (`guideAt`) |
| `src/paged.ts` | `pageOf`: one page of a list with its range |
| `src/read-model/` | The finance read model: rows as finance types, the projection (`projectFinance`, or a table at a time with `projectRows`), selections (balances, budgets, category spend), places and the map maths (`clusterPins`, `fitFrame`), Activity's filters, load states (`loadStateOf`), the main currency (`mainCurrencyOf`), Review's inbox (`inboxOrder`), category order, splits per transaction |
| `src/receipts.ts` | Where a receipt photo sits in storage (`receiptPath`), a transaction's receipt lines (`receiptDetails`), `receiptMismatch` |
| `src/split/` | Splitting paid bills: amounts per person (`planSplit`), items from a receipt, and the split page's state (`startDraft`, `splitReducer`, `previewSplit`) |
| `src/user-photo.ts` | `userPhotoUrl`: the Google photo from a Supabase user |
| `src/write-plans/` | Ledger commands as plans: each returns the rows to insert, patch and soft-delete (`RowWrites`), or why nothing can be written, and writes nothing. Transactions, transfers, balance corrections, budgets, categories, debts, wallets, merchant names, bills, imports, places, splits (`planSplitRecord`), review decisions (`planReview`, `planReopen`), and `undoWrites` for a toast's Undo. `applyToTables` is the in-memory applier |

## Calendars

The zone is always a parameter. The phone builds its calendar from the device zone (`apps/mobile/lib/dates/device-calendar.ts`). The web builds it from the profile's finance timezone, else the browser's (`apps/web/src/lib/ledger/use-ledger.tsx`).

## Scripts

```bash
pnpm --filter @repo/core test         # Vitest
pnpm --filter @repo/core check-types
pnpm --filter @repo/core lint
```
