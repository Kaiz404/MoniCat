# AI pipeline

Moni turns natural language, receipt photos, and (on Android) bank notifications into transactions. Moni chat, a pushed page, also answers finance questions from pre-aggregated metrics and drafts splits and category changes. Inference runs on the Go backend (`apps/backend`) against OpenRouter. The client decides what needs review ([Routine detection](#routine-detection)).

## Flow

### Transaction extraction (queue)

```
Input (chat text / receipt photo / notification / + chooser scan or voice)
  → MMKV processing queue                 apps/mobile/lib/ai/processing-queue.ts
  → queue processor (inline, no service)  apps/mobile/lib/ai/queue-processor.ts
      run by: the notification listener's task right after it queues an alert,
              the evening reply, the app (open, foreground, back online, Say it/Scan/chat),
              Retry, the in-process backoff timer, and a 15-min WorkManager task (apps/mobile/lib/ai/queue-task.ts)
  → run-extraction                        apps/mobile/lib/ai/run-extraction.ts
  → AiClient                              @repo/ai (createAiClient; the phone's adapters in apps/mobile/lib/ai/client/)
  → Go backend                            apps/backend (Gin, stateless)
  → OpenRouter
  → routine detection                     packages/core/src/capture/routine.ts
      second alert for one payment → counted once with the first (apps/mobile/lib/proposals/pairing.ts; see Duplicate detection)
      reload or card bill naming both wallets → a transfer in transactions (metadata.ai_suggested)
      routine notification → transactions (metadata.ai_suggested, a bolt on its row and "added automatically" on its page; metadata.alert keeps the alert)
      otherwise            → proposed_transactions (category/merchant prefilled from history)
  → Review deck (apps/mobile/app/review.tsx) → Approve / Not mine
```

The capture entry points that feed the queue silently, without a chat message, are the tab bar's + chooser: Scan a receipt (`apps/mobile/app/capture/scan.tsx`) and Say it (`apps/mobile/app/capture/say.tsx`).

The web's Add > Ask Moni sends a typed sentence to `/v1/extract/text`, and `draftFromExtraction` (`@repo/core`, shared with the phone's Say it and Scan) fills Type it from the read for the user to check. Both pass the sentence itself as `said`. When the reader skips it or finds no amount, the amount beside a currency word fills the draft (`spokenMoney`), unless the words are a question, a reminder or a plan. A transfer that names one wallet gets the other guessed from the default, and new money ("added 48 in cash") is income.

### Moni chat

```
User message (text / inline receipt-camera photo / tap-to-talk)
  → apps/mobile/lib/ai/chat/orchestrator.ts (heuristic routing; a thinking card holds the turn)
  → extract path: run-extraction (sync for text) or processing queue (images) → draft card in thread
  → analyze path: runAgentTurn over POST /v1/chat/step (tools run on the phone, each tool's step label on the thinking card)
      → split / category drafts as cards, else a tool's card or the on-device answer card with the reply as caption, or prose
  → bills attached (/chat?bills=a,b&ask=): always the analyze path, the ids in a "Bills:" line; a photo with one bill is its receipt
  → extract skipped → auto-retry analyze → clarify with quick-reply chips if both fail
```

The analyze path falls back to one `POST /v1/chat/analyze` call when the agent is off. On the phone that is for the rest of the session after the backend answers `/v1/chat/step` with a 404 (`apps/mobile/lib/ai/chat/agent-context.ts`). On the web it is a build with `NEXT_PUBLIC_MONI_AGENT=off`, which also hides Split's chat route.

**Chats.** The user starts one with New chat. Each chat has an id, its start time, the local day it began in the finance timezone (`apps/mobile/lib/ai/chat/sessions.ts`) and its first question as its title. Chats live on the phone only, in the `moni-chat` MMKV, written by `apps/mobile/lib/ai/chat/messages.ts`: `chats` lists the ids newest first and `chat:<id>` holds each. Opening chat from Home's ask box or the + chooser continues the latest chat if it began today, else starts blank. A request (Suggest a budget, a pre-filled question, bills to split) starts a new chat. `apps/mobile/app/chat/history.tsx` lists every chat under its day.

Messages are a discriminated union. `assistant_draft` holds a `proposalId`, `assistant_card` an `AnswerCard`, and `assistant_noticed` the lines of "Moni noticed". Answer cards are client-side: `pickAnswerCard` in `@repo/core` (`packages/core/src/chat/answer-cards.ts`) picks `category_spend`, `budget_progress` or `bill_due` from the question's topic and fills it from the ledger (`buildAnswerSnapshot`), so the model never sets a card's numbers.

API history is the last 6 question and answer pairs of the open chat whose answer was a successful analysis (prose or a card's caption), each prefixed with its local `[HH:MM]`. Drafts and errors are never sent. The backend keeps no conversation, so a new chat's first request carries no history. Failures show a short message by category (not configured, offline, rate-limited, signed out, other), never the backend reason. The snapshot carries no debts, so a question about what the user owes or is owed gets one sentence saying Moni can't see debts here and that the Debts tab lists them.

**Agent tools.** The tools run on the device. `packages/core/src/chat/agent/` holds the one registry, `AGENT_TOOLS`: ten read tools, among them `find_unusual` and `get_receipt`, and two draft tools. Each tool has a Zod input, a fixed step label and a pure `run` over the projection that returns small results with money already in glossary form. `runAgentTurn` drives `POST /v1/chat/step` for at most `AGENT_MAX_ROUNDS` tool rounds and `AGENT_MAX_CALLS` calls. Drafts (a category change, a bill split) come back for the user to confirm, and no tool saves anything. On the phone a split card records through `recordSplit` with Undo, Edit opens `/transaction/<id>/split?draft=` (`splitDraftParam` in `@repo/core`), and a later split of the same bills folds the earlier card. `apps/backend/internal/chat/agent_tools.json` is generated from the registry with `pnpm --filter @repo/core gen:agent-tools`, and a core test fails when it is stale. Design: [research/moni-chat-agentic-2026-12.md](research/moni-chat-agentic-2026-12.md).

### When the backend is unavailable

A capture is never lost because the backend is down. `unavailable`, a non-2xx response, a network failure, a 100 s timeout, a store write that throws, and a row Supabase has not accepted within 10 s all leave the item queued. The processor turns store sync on itself before the first item, because with the app killed nothing else has. Only `skipped` is terminal: one-time codes, non-transactions, no linked wallet in a wallet list pulled from Supabase (a stale local list retries instead), and a receipt image that can't be read.

| Rule | Value |
| --- | --- |
| Backoff, shared by the queue | 30 s, doubling to a 1 h cap. One failed request ends the run, because an outage is shared. Any answer from the backend resets it. Every failed try counts, so a burst of alerts during an outage doubles the wait once per alert: five alerts leave the timer at 8 minutes. The next alert, app open and the periodic task still try at once. |
| Immediate retries | App open, app foreground, connectivity returning, the next capture, Retry |
| Retries with Moni closed | The backoff timer while the process lives, and the periodic task: `expo-background-task` (WorkManager) every 15 minutes or more, only with a network |
| One run at a time | A trigger during a run joins it, and the run reads the queue once more before it ends |
| Order | Fewest failed attempts, then oldest, so an item that always fails can't block a fresh one |
| Give up | 7 days after capture, and only after a failed try: the capture becomes `gave_up` and waits for Retry |
| Size | 200 live items and 20 finished ones. Finished items go first, then what gave up, and an unread capture last |

No foreground service runs the queue. Play allows `dataSync` only for work the user starts (#194), and an alert arrives on its own. The notification listener's headless task queues the alert, and every payload the native inbox kept, before it awaits the queue. Its service holds a wake lock for up to two minutes (`RNAndroidNotificationListenerHeadlessJsTaskService.kt`: the 100 s request and the 10 s wait for Supabase), so an alert lands in seconds with Moni closed. The native inbox (`CaptureHandoff.kt`) lets a payload go only once it is queued. A payload handed over twice is a repeat in the capture log and is not queued again.

React Native pauses JS timers once Moni is in the background and no headless task runs, so each run also starts a `MoniQueueRun` headless task that lasts as long as the run, up to 10 minutes. A Say it, Scan or chat read the user leaves mid-run keeps its timers. Android can still freeze or stop a background process, and the next run puts back what it left `processing`. The periodic task schedules through WorkManager with a 15-minute floor, waits for a network, and runs only while Moni is in the background, since the app's own triggers cover the foreground.

The queue lives in MMKV, so it survives a kill. An item killed mid-request returns to pending on the next start. A retry is idempotent because a queue item's id is the id of the row it writes: `runExtraction` returns the existing proposal or transaction without calling the backend. A paired alert is found the same way, inside the row that holds it. Signing out clears the queue, so a waiting capture can't land in the next account.

Debug tools' capture log shows **Trying again** while Moni keeps trying and **Couldn't reach Moni** once it gives up. Capture sources counts what gave up, per app and in total, from the queue, because the log holds only 50 entries.

Say it and Scan read live, not through the queue, so they hold the capture when a read is `unavailable`: the transcript, or the scan moved out of the cache. The failed page offers Try again on the same capture, Keep it for Review, and Type it instead. Leaving the page or a kill also keeps it, and it arrives as a proposal in Review. A chat receipt reports that it stays queued after the first failed try. A chat sentence stays in the thread for the user to send again.

If `EXPO_PUBLIC_AI_API_URL` is unset, the phone uses a mock client that returns `unavailable`.

## Routine detection

Routine detection is on-device and deterministic. The user's own transaction history is the model.

- Similar means the same type and currency, and the same merchant (ids and digits stripped), or for notifications within 100 m at a similar amount. Manual inputs ignore location, because users often log them away from where the money was spent.
- The first transaction of a kind always goes to review. Afterwards the most recent similar transaction's category is prefilled.
- A notification is added without review when the last (up to 3) similar transactions agree on one active category and the amount is at most 3x the largest of them. Correcting a category breaks the streak, so the next one returns to review until the last 3 agree again.
- History never auto-adds a transfer. Only an alert naming both wallets does ([Duplicate detection](#duplicate-detection)). Notification transactions are dated when Android posted the notification.

## Duplicate detection

One payment often reaches Moni twice. `apps/mobile/lib/ai/duplicates.ts` is a pure matcher over recent transactions and pending proposals. Each match has a confidence: `high` acts on a notification without asking, and `low` only ever asks in Review, where the card shows "Maybe a duplicate". Amounts and currency must match exactly.

| Kind | Rule | Confidence and resolution |
| --- | --- | --- |
| Re-posted notification | Same Android notification key and post time as one already queued (title and text when a copy has no key), at any age. The same words with another post time go on to the rows below | Not queued (`apps/mobile/lib/notifications/notification-repeat.core.js`). Past the 50-entry log, `findProcessedAlert` skips it before the model call |
| `same_purchase` | Bank alert and e-wallet alert (two notifications, wallets of those two kinds per `apps/mobile/lib/ai/institutions.ts`), within 10 min, and the merchants share a word or the bank's merchant names the e-wallet ("TNG DIGITAL", "GRAB\*FOOD") | `high`: counted once |
| `same_purchase` | The same two alerts within 60 min otherwise: merchants disagree, one is unknown, or past 10 min | `low`: both stay in Review |
| `same_purchase` | One alert posted again: the same app, title and text within 20 h with another post time (`repeatsAlert` in `@repo/core`) | `low`, and never auto-added, even with a rule or when every earlier copy was Not mine |
| `same_purchase` | Any other same-type pair within 12 h whose merchants share a word (company suffixes like "Sdn Bhd" ignored) or where one is unknown. Includes two alerts from one app, which are never counted once without asking, so three real identical payments stay three | `low`: both stay in Review |
| `transfer_pair` | The two legs of one movement within 10 min: an expense in one wallet and income in another, or a transfer row that fills the other's gap. A one-way alert joins a complete transfer only if its merchant names the far side, so a second RM100 purchase from Maybank is not the reload's leg | `high`: one transfer. On a notification, counted once and added automatically. A Review capture this completes joins the ledger, as when the bank's alert came first |

A row counts at most two captures. `apps/mobile/lib/proposals/pairing.ts` is the one path for both automatic pairing and the Review card's controls. `pairCapture` folds the capture into the other row and keeps it whole in `pairing` (`proposed_transactions.pairing`, or `metadata.pairing` on a ledger row), and either arrival order lands on the same row: the bank's wallet, the e-wallet's merchant and category. A ledger row the user already reviewed keeps their merchant and category. The folded alert stays in the capture log as Same payment, and `undoPairing` makes it its own capture in Review and restores the row. On a card with any match, **Same payment** or **It's a transfer** runs the same `pairCapture`, and Approve keeps both.

**Category guess.** `guessCategory` in `@repo/core` (`packages/core/src/capture/category-guess.ts`) ranks a capture's likely categories on the client. It tries the user's own filing of the same merchant, then `CATEGORY_CLUES` (Malaysian merchants and source apps that name a category, such as KFC, Petronas, TNB, Netflix, Tolls and Transit), then the reader's `categoryHint` word. The first of those three that names an active category of the capture's type is the prefill for notification, text and Type it captures. It matches by name, so a category the user made with that name is the one filed. Below it, merchants sharing a first word and the user's most-filed categories of that type fill the category sheet's Suggested row (up to three, shown only while nothing is picked), computed on the phone when the sheet opens. A prefill never adds a row by itself: the capture still goes to Review. The notification prompt does not ask the reader for a category word, so alerts rely on history and the clue table.

**Credit-card bill payments.** The same reader turns a card payment into a transfer. It matches the bank's and the issuer's wording ("Payment of RM500.00 to Credit Card ending 1234", "We've received your credit card payment"), not spending on the card, a due-date reminder, or a fee. The card is the `credit` wallet whose account hint is in the text, then the one whose bank the text names, then the only card. With no credit wallet the alert stays an expense in Review, because Moni has not counted that card's purchases, and the card says what would make it a transfer.

**Reloads.** Extraction returns income or expense for a notification, so `apps/mobile/lib/ai/money-movement.ts` reads the alert on-device, before routine detection, and turns a reload into a transfer. The banks and e-wallets are rows in `KNOWN_INSTITUTIONS` (`apps/mobile/lib/ai/institutions.ts`), each with its Android packages and the names alerts use, so a new bank is one row.

- A bank alert (expense from a bank wallet) that names an e-wallet with a reload word or a transfer word ("RM100.00 transferred to Touch 'n Go eWallet") goes from that wallet to the user's wallet for that e-wallet.
- An e-wallet alert with a reload word goes into that wallet, from the bank it names, else Review asks which wallet paid.
- Prepaid airtime ("Hotlink reload"), a physical TNG card, GO+ and reversals stay as they are.
- With both wallets known and no doubt, the row joins the ledger, marked as added automatically. A DuitNow transfer, which can go to a friend's e-wallet, asks in Review, and the card offers **It's spending**.
- With no wallet for that e-wallet the alert stays an expense in Review, because it is the only trace of that money, and the card says what would make it a transfer.
- Either alert can arrive first. The second is a `transfer_pair` and folds in, and a Review capture it completes joins the ledger.

Processing is idempotent. A proposal's `notification_received_at` is Android's post time, which a redelivery repeats, and `alertKey` (app, title, body, post time) identifies the delivery on proposals, ledger rows and folded captures. A redelivered notification creates nothing and is logged Ignored. The same words with another post time within 20 hours may be one payment told twice, so they go to Review; later than that they are a second payment. Android's own notification key is kept on the capture (`notification_key`) and on the row it adds (`metadata.alert.notificationKey`): the same key on two copies means the bank's app updated one notification.

A possible `same_purchase` duplicate is never auto-added. Saving a manual entry that matches an existing purchase asks "Add anyway?".

## Finance facts

Chat answers balance, payday, subscription and affordability questions from facts computed on the client (`packages/core/src/chat/facts.ts` and `packages/core/src/chat/forecast.ts`), one block per currency in the snapshot. Nothing is stored except the user's verdicts. The model narrates and never computes.

- **Balance**: cash, bank, debit and e-wallet wallets (opening balance plus ledger). Credit cards are left out.
- **Recurring series**: one series per currency, type and merchant (`merchantKey`). It needs 3 payments in a row on a weekly (6 to 8 days), biweekly (12 to 16) or monthly (27 to 34) cadence, with amounts within 20% of the median (2% for weekly and biweekly spending, so weekly groceries are not a bill). It ends once a payment is 3 to 5 days overdue. Transfers, balance adjustments and debt mirrors are ignored. Kind is income, subscription (Subscriptions or Entertainment category) or bill.
- **Overrides**: `recurring_overrides` rows hide a dismissed series and mark a confirmed one as certain, optionally fixing its kind, amount and day of month.
- **Payday**: the confirmed income series, else the most regular monthly one.
- **Forecast** to payday, else month end: balance − bills due before it + trusted income before it − day-to-day spend. Day-to-day spend excludes recurring series. Its light, typical and heavy cases are the P10, P50 and P90 of spend in 7-day windows (shorter when the horizon is) over the last 8 weeks. The forecast shows only with all of these: at least 45 days of history; the balance of every liquid wallet in use (holding money or used in the last 8 weeks) confirmed within 30 days (`wallets.balance_confirmed_at`); logged coverage of at least 70% (logged spending over logged spending plus balance corrections that lowered a balance, last 8 weeks); a positive balance; without a payday, no more unscheduled income than 20% of spending; and a range no wider than 40% of the balance. Otherwise it is `insufficient` with reasons, and the model says what it can't see.
- **Balance check**: `walletsNeedingConfirmation` lists the in-use liquid wallets holding the forecast back (never confirmed or older than 30 days), using the forecast's own in-use rule. Home's check-in asks about one main-currency wallet once that currency has 45 days of history. "That's right" stamps `balance_confirmed_at`, "Fix it" opens the wallet page's balance edit, and "Not now" hides it for 7 days on that device.
- **Afford**: when the question asks about affording ("afford", "can I buy/spend", "should I buy", "enough for"), its amount (`RM800`, or a bare number) is subtracted on-device. The reply is yes only if the worst case stays at or above 0.
- **Backtest**: `backtestForecast` replays synthetic salaried ledgers day by day in a core test and checks how often the real balance before payday falls inside the forecast range. Real accuracy needs replay over real ledgers.

## Wire contract

The Zod schemas in `@repo/types` define the contract: `ai.ts` (extraction), `chat.ts` with `finance-snapshot.ts` (chat analyze), `chat-agent.ts` (chat step), `budget-suggest.ts` and `places.ts`. The Go structs in `apps/backend/internal/{extract,chat,places,budget}/types.go` mirror them, checked by the golden fixtures: one JSON file per request and response shape in `packages/types/fixtures/ai/`. `@repo/types` parses each with Zod (no key dropped), and `apps/backend/internal/contract` decodes each into the Go structs with unknown fields refused, runs the handler's binding rules on a request, and re-encodes a response to the same JSON. A field one side lacks fails a test. Change a shape on both sides and its fixture together. `@repo/ai` parses every response at the network boundary: a body that does not parse is `unavailable`, and keys a newer backend adds are dropped.

Auth is `Authorization: Bearer <supabase-user-jwt>`, verified against the JWKS (ES256). Errors are `{ error, details? }`. Until the JWKS has loaded, every authenticated request gets a 503 with `Retry-After: 30` and `details.retryAfterSeconds`, and no request passes auth without verified keys. The client treats any non-2xx or network failure as `unavailable`. The gateway answers CORS only for the browser origins in `CORS_ALLOWED_ORIGINS` (the web app). The phone sends no `Origin`.

### Extraction

Every extract endpoint returns:

```ts
type ExtractResult =
  | {
      status: 'ok';
      extraction: {
        amount;
        type;
        currency;
        merchant;
        description;
        walletHint;
        categoryHint;
        walletId;
        transferToWalletHint;
        transferToWalletId;
        confidence;
        reasoning;
        occurredAt; // YYYY-MM-DD or null; text and receipts only
        itemCount?; // whole number 1-200; receipts only, absent when the reader has no count
        receipt?: {
          // receipts only, absent when the reader found no priced line and no extra
          lines: { name; quantity?; amount }[]; // every priced line, at most 60; amount is the line total
          subtotal?;
          tax?;
          serviceCharge?;
          discount?; // positive, in the receipt's currency, rounded to cents
          linesMatchTotal; // false when lines + tax + service charge - discount is far from amount
        };
      };
    }
  | { status: 'skipped'; reason: string } // input isn't a transaction
  | { status: 'unavailable'; reason: string }; // backend model failure (the queue retries)
```

`type` is `income`, `expense` or `transfer`. A transfer uses `walletId` as the source wallet and `transferToWalletId` as the destination, and either may be `null` for the user to complete in Review. Receipt and notification extraction return income or expense only, and the client reads reloads and card payments itself. Text extraction detects transfers ("move 500 from Maybank to savings").

Text and image requests carry optional `clientNow` (device local time, RFC 3339 with offset) and `timezone` (IANA). Without them the backend sends no `TODAY` line and returns `occurredAt: null`.

A receipt's `merchant` is the Shop or note line: the shop's everyday name and up to 4 items, as in `Mr DIY: hair treatment, glue gun, hook, glue stick`, or `... and 3 more` past four. The model returns the clean name and an `items` array. The backend joins them (`receiptNote` in `apps/backend/internal/extract/service.go`) and puts the full item list in `description`. The receipt prompt also names one category from a fixed list that matches the stored category catalogue (`Food & Dining`, `Shopping`, `Healthcare`, ...), so the client's name match finds it.

For `receipt`, the model returns every priced line with its line total, the printed subtotal, the tax and the service charge or tip added on top (null when the total already contains them), and the discount. The backend (`apps/backend/internal/extract/receipt.go`) keeps lines with a name and a positive price, caps them at 60 and rounds every amount to cents. When lines + tax + service charge - discount sits more than max(0.10, 0.01 per line + 0.05) from the total, it keeps the lines and sets `linesMatchTotal: false`. The client turns it into minor units (`receiptFromExtraction` in `@repo/core`), and the phone's camera capture saves it on the transaction as `metadata.receipt` (`receiptDetailsSchema` in `@repo/types`, with the receipt's own `totalMinor`). A receipt read for a transaction already in the ledger uses the same endpoint and keeps only the lines (`receiptFromResult`, `planReceiptDetails`). The transaction's amount stays what was paid, and `itemsFromReceipt` makes the split's extras absorb any gap. The prompt asks for numbers in the receipt's own format, so "Rp 48.000" reads as 48000.

The backend leaves `itemCount` out unless the model returned a whole number from 1 to 200, so a missing or garbage `item_count` never fails a receipt.

### Chat analyze

`POST /v1/chat/analyze`:

```ts
// Request
{ message: string; snapshot: { schema: "finance_assistant_tool_v4"; generatedAt: string; currencies: Record<ISO4217, FinanceAssistantCurrencySnapshot> }; history?: { role: "user"|"assistant"; content: string }[]; tone?: "friendly"|"direct"|"playful" }

// Response
{ status: "ok"; reply: string; modelId: string } | { status: "unavailable"; reason: string }
```

`tone` is the voice the user picked for Moni chat on Profile (`moniToneSchema` in `@repo/types`, stored as `preferences.moni_tone` on the profile). The backend fills the prompt's Voice line from it. A missing or unknown tone means friendly.

Money in replies follows the glossary (`RM365.10`, `−RM45.90`). The client sends plain numbers. Before the prompt, the backend rewrites each money field in a currency block as the string the reply should quote, written as `formatMoney` in `@repo/core` writes it (`RM1,116.20`, `S$78.40`, `¥1,234`, `CHF 78.40`). The symbol and decimals come from `apps/backend/internal/chat/currencies.json`, generated from core's currency table, and the prompt says to copy them. A Go post-pass (`apps/backend/internal/chat/money.go`) then rewrites any ringgit amount the model still writes its own way (`MYR 365.10`, `1500 MYR`, `RM 42`, `-RM45.90`), turns a leftover word `MYR` into `ringgit`, and drops a minus after "down", "short", "over" or "by". The money keys are a list there, and a test fails when the golden snapshot carries a number the list doesn't classify.

### Chat step

`POST /v1/chat/step`:

```ts
// Request
{ message: string; snapshot: FinanceSnapshot; history?: ChatHistoryMessage[]; tone?: MoniTone;
  turns: ({ role: "assistant"; calls: { id: string; name: string; arguments: string }[] }
        | { role: "tool"; callId: string; name: string; content: string })[] }

// Response
| { status: "ok"; kind: "answer"; reply: string; modelId: string }
| { status: "ok"; kind: "tools"; calls: { id: string; name: string; arguments: string }[]; modelId: string }
| { status: "unavailable"; reason: string }
```

The app drives the loop, and the backend keeps nothing between steps. `runAgentTurn` adds `snapshot.calendar` to every step: the user's today and the seven days before it, each as `Sun 2026-12-06`, so the model reads weekdays instead of working them out. The calendar is in the snapshot, not the message, because the number check reads bare numbers in the message as amounts. The app sends the question with `turns: []`, and the model answers or asks for tools. The app runs the tools on its own ledger, appends the calls and one `tool` turn per result (money already written the glossary way), and sends the question again. Zod: `packages/types/src/chat-agent.ts`. Go: `apps/backend/internal/chat/agent.go`.

- **Tools.** The model sees the function list in `apps/backend/internal/chat/agent_tools.json`, embedded in the binary. A returned call must name a listed tool and carry a JSON object as arguments (empty means `{}`). A missing, oversized or reused call id is replaced. A malformed call goes back to the model once as a `tool` error message in the same request, and a second one forces an answer. `parallel_tool_calls` is on. A request whose turns are not a well-formed conversation (a result without its call, a call without a result, a reused id) is a 400.
- **Caps.** `AGENT_MAX_ROUNDS` (3) tool rounds and `AGENT_MAX_CALLS` (8) calls per question, the same constants in TS and Go, and `turns` at most `2 × rounds + calls`. A contract test checks all three. Three rounds fit find, then read, then draft (search, `get_receipt`, `draft_split`). `get_receipt` and the drafts also take a filter, so the common case needs two. At the round cap, or when the calls asked for would pass the call cap, the step forces an answer.
- **Forced answer.** The step asks again with `tool_choice: "none"` and, after a tool round, a closing note: no more calls, a `draft_*` call that returned an error drafted nothing, and bills it found but did not draft are named for the user to confirm, never "I can't split". DeepSeek sometimes answers that call with nothing, or writes its tool call out as text (DSML, `<｜DSML｜ ...`). Then the step asks once more with no tools in the request (`agent-answer-plain`), the earlier calls and results written into one user message as plain text. Tool-call markup (DSML, DeepSeek's special tokens, `<tool_call>`, `<invoke>`) never reaches the user: the reply is cut where it starts, and a reply that is empty after the cut is `unavailable`.
- **No JSON mode.** Step calls are plain text, because the provider does not promise to honour JSON mode with tools on the same call, and `require_parameters` would refuse hosts that lack either. The prompt asks for plain prose. A reply still wrapped as `{"reply": ...}` is unwrapped, and a reply that is only other JSON (`{"reply":""}`, a tool call written as JSON) counts as empty. The first forced-answer call keeps the tools in the request with `tool_choice: "none"`, so the cached prefix holds and earlier tool calls stay valid. Only its plain retry drops them. Replies get the same glossary post-pass and 2000-character clamp as analyze, and lose a leading `[12:01]` send time copied from history.
- **Prompt order** is fixed for prompt caching: system prompt, the tools, history, the snapshot and question, then the turns.
- **Money examples.** The step prompt gives its money examples as `RM600` and `SGD 78.40`, while the snapshot writes `S$78.40`. With the snapshot's wording in the examples, splits of a trip paid in two currencies came out right half as often in the `chat-agent-convo` suite. Re-run that suite before changing them.
- **Number check.** Every amount in the reply written the way the app writes money (`RM1,116.20`, `−RM45.90`, `SGD 78.40`, `CHF78.40`, and every symbol `currencySymbol` in `@repo/core` prints, such as `CA$`, `CN¥`, `NT$`, `Rp`, `₺`, read from the same `currencies.json`) must appear in the snapshot as the model saw it, a tool result, the user's own words or one of Moni's earlier replies. Sign aside, `RM600` equals `RM600.00`, and a rate such as `USD 13.8%` is no amount. The user's words go through the glossary post-pass first, so "rm 300" and "300 ringgit" read as `RM300`, and a bare number ("can I afford 300?") counts as that amount in each currency the snapshot holds. If an amount is missing, the model is asked once more to drop those figures without saying so, or to say it can't work out a figure the question needs. A second miss, or a miss with under 8 s of the step's deadline left, returns `{ status: "unavailable", reason: "ungrounded" }`.
- **Draft check.** A reply that says it drafted, redrafted or updated something ("I've drafted", "Updated: ...") when no `draft_*` call in this question returned a draft goes back once, with tools on and time left, asking for the draft call.
- **Rate limit.** A question costs one request of the per-user AI limit: only a step with empty `turns` spends it. An admitted question grants the user `AGENT_MAX_ROUNDS` follow-up steps, held in memory for 10 minutes (at most 24 unspent), and each follow-up step spends one. A follow-up with none granted gets 429, so a client that makes up `turns` gains nothing over the AI limit. The step body is capped at 1 MiB.
- One step makes at most six model calls (a tool turn and its one retry, then a draft check turn and its retry or a forced answer and its plain retry, then a grounding retry and its plain retry), within one 30 s deadline. A 429 waits up to 5 s.

### Budget suggestion

`POST /v1/budget/suggest`:

```ts
// Request
{ category: string | null; currency: ISO4217; months: { month: "YYYY-MM"; spentMinor: number }[]; answers: { question: string; answer: string }[]; tone?: "friendly"|"direct"|"playful" }

// Response
| { status: "ok"; step: "questions"; questions: { text: string; choices: string[] }[]; modelId: string }
| { status: "ok"; step: "suggestion"; amountMinor: number; note: string; modelId: string }
| { status: "unavailable"; reason: string }
```

The route is stateless and has two steps. Without `answers` the model asks 1 to 3 short questions that size a monthly budget for `category`, each with up to 4 choices. With `answers` it returns a monthly amount and a one-sentence note on how it got there. `category: null` means the whole month's total budget. `months` (at most 6, oldest first) reaches the model as glossary money (`RM521.30`, `SGD 78.40`) under month names, and the prompts start from that history when there is one.

The server floors the model's amount to whole units and refuses 0 or less and 100,000 units or more (the apps' plan limit, `PLAN_LIMIT_MINOR` in `@repo/types`) as `unavailable`. It runs ringgit in the note and choices through the chat money post-pass, and clamps text to the Zod limits (question 200, choice 60, note 300, counted in UTF-16 like Zod). A reply with no usable question or no note is `unavailable`. `tone` fills the same Voice line as chat. Zod: `packages/types/src/budget-suggest.ts`. Go: `apps/backend/internal/budget`.

Both apps run it in Moni chat: the questions arrive one message at a time with their choices as quick replies, a typed reply is an answer, and the amount comes back as a draft card. `budgetReply` and the functions beside it in `packages/core/src/chat/budget-ask.ts` hold the steps both apps follow. Both build `months` with `suggestionMonths` (`@repo/core`): the three full months before this one, from the first spending on.

## Consent

Moni's AI is part of having an account (#263). Continuing at sign-in agrees to the Terms and Privacy policy, which say what goes to AI providers. There is no opt-in page, no per-use switch and no off switch. A user who wants no AI deletes the account. The one in-app mention is the notification access sheet's line that the alerts Moni keeps go to Moni's AI (Play's prominent disclosure). The backend reads no consent claim. The database objects left from the earlier opt-in are in [DATABASE.md](DATABASE.md).

## Model allocation

Every flow uses one model, `deepseek/deepseek-v4.1-flash-1017` on OpenRouter. The source of truth is `llm.Model` in `apps/backend/internal/llm/models.go`, and `pnpm --filter backend test:live` fails if OpenRouter stops serving it. Compare a replacement on the eval suites first ([evals/README.md](../evals/README.md)). Only models cheaper than the current one, with a zero-data-retention OpenRouter endpoint that supports JSON mode, are candidates.

| Flow | Endpoint | Retry and 429 behaviour |
| --- | --- | --- |
| Text extraction (live) | `/v1/extract/text` | One retry on unparseable output; 429 waits up to 3 s |
| Receipt images (live) | `/v1/extract/image` | No retry; 429 waits up to 5 s |
| Notifications (background) | `/v1/extract/notification` | One retry on unparseable output; 429 waits up to 30 s |
| Chat finance analysis | `/v1/chat/analyze` | No retry; 429 waits up to 10 s; snapshot context keeps tokens bounded |
| Chat step (agentic) | `/v1/chat/step` | One retry for a malformed tool call, one for an ungrounded amount; 429 waits up to 5 s; plain text, not JSON mode ([Chat step](#chat-step)) |
| Budget suggestion | `/v1/budget/suggest` | No retry; 429 waits up to 10 s |

The phone drops one-time codes before they reach `/v1/extract/notification` (`isOneTimeCode` in `apps/mobile/lib/notifications/notification-filter.core.js`). The backend skips them too (`apps/backend/internal/extract/one_time_code.go`, the same rule and the same `apps/backend/internal/extract/testdata/one_time_codes.json`), because a model has read them as payments. A safety footer ("Never share your TAC", "Never share your PIN") or a payee named TAC is not a code. A bare number beside a share warning counts as a code only when the alert lacks money and transaction wording, so a payment's card ending, date or hotline is no code.

Every request except a chat step asks for `response_format: json_object`. Every request disables reasoning and sets `provider.require_parameters`, so OpenRouter routes only to upstream hosts that honour JSON mode, or the tool parameters of a chat step. It also sets `provider.zdr: true` and `provider.data_collection: "deny"`, so a prompt reaches only hosts on OpenRouter's zero-data-retention list that neither store nor train on it. Keep ZDR on in the OpenRouter account's privacy setting too, so a request that missed the fields can't fall through.

`llm.CompleteJSON` strips fences and rejects malformed output. A reply cut off at `max_tokens` (`finish_reason: length`) is retried once with double the budget, and each attempt keeps the flow's 429 wait cap. The extraction retry runs only on unparseable output, including a host's own 400 "Failed to generate JSON", never on a truncated reply, another HTTP error or a 429 past its wait cap, so a flow makes at most 2 calls. Token budgets: chat 900, budget suggestion 600, text 768, notifications 512, receipts 4096. Receipts run at temperature 0.1.

### Rate limits and cost

- OpenRouter bills prepaid credit per token and has no tight per-minute limits on paid models.
- The backend rate-limits per user (20 requests a minute, burst 8), so one client can't drain the shared credit. A chat step question counts once, and its follow-up steps spend the 3 it grants.
- Live flows return `unavailable` after a short 429 window. Notifications wait up to 30 s.
- Receipts stay cheap because the client crops, filters and downscales to a single JPEG of at most 1024 px on-device before sending.

## Tracing

Every extract and chat request is one [Langfuse](https://langfuse.com) trace, sent by the backend over OpenTelemetry (`apps/backend/internal/tracing`) to the JP cloud project. Without `LANGFUSE_PUBLIC_KEY` and `LANGFUSE_SECRET_KEY` nothing is sent.

- **Trace:** named for the route: `extract-text`, `extract-receipt`, `extract-notification`, `chat-analyze`, `chat-step`, `budget-suggest`. A `chat-step` trace is of type agent, with metadata `round` (tool rounds before this step) and `kind` (`answer` or `tools`). Input is the request, output the response. Metadata `status` is `ok`, `skipped` or `unavailable`, `reason` says why, and `app` is a notification's package. An `unavailable` answer is level ERROR. Evaluators and saved views target these names, so keep them stable.
- **Generation:** one per model attempt, nested in the trace: `extract-transaction`, `read-receipt`, `classify-notification`, `answer-question`, `agent-step` (tools on), `agent-answer` (tools off, forced or grounding retry), `agent-answer-plain` (no tools in the request), `suggest-budget-questions`, `suggest-budget`. Each carries the messages, the raw model output, model, parameters, tokens and OpenRouter's cost. A failed attempt is ERROR, and a truncation or 429 is WARNING.
- **Attributes on every span:** `userId` (the Supabase user id), `environment` (`LANGFUSE_TRACING_ENVIRONMENT`: `production`, `development`, `live-test`, `eval`) and `release` (the Cloud Run revision).
- **Receipt images** go to Langfuse media storage and appear in the trace as a media token, never as base64.
- **Content:** `LANGFUSE_CAPTURE_CONTENT` defaults to off in `production` and on elsewhere. Off, a trace keeps names, timings, tokens, cost, status and errors, but no request, reply, image or model reason. Turn it on in production only once the privacy policy names Langfuse as a processor.
- The response header `X-Trace-Id` names the trace, so a client can attach feedback to it. No client reads it.
- **Account deletion** removes the user's traces: `delete-account` lists them through the v2 observations API by `userId` and sends their IDs to `DELETE /api/public/traces`, which takes observations and scores with them. Langfuse finishes the delete asynchronously, usually within 15 minutes ([data deletion](https://langfuse.com/docs/administration/data-deletion)). The listing reaches only the plan's data access window, 30 days on Hobby ([data access](https://langfuse.com/faq/all/data-access-vs-data-retention)), so older traces stay stored (`docs/launch/retention.md`).
- **Retention:** the `langfuse-sweep` Edge Function, run daily by `pg_cron`, lists `production` observations that started more than 25 days ago and deletes the traces of those carrying a `userId` the same way, so no user's trace reaches the 30-day window. Eval runs trace under the `eval` or `development` environment (as the user `eval-runner`) with `sdk-experiment` experiment roots that carry no user, so experiment history stays ([supabase/README.md](../supabase/README.md#edge-functions)).

## Evals

`evals/` holds labelled cases for text, notifications, receipts and chat, run against the real backend as Langfuse experiments with `pnpm --filter @moni/evals eval`. Suites, datasets, scores and how to compare runs: [evals/README.md](../evals/README.md).

## Extraction pipeline details

- **Prompts** live in `apps/backend/internal/extract/prompts.go` and `apps/backend/internal/chat/prompts.go`.
- **Wallet selection.** The client's `wallets[]` goes into every extraction user message as `AVAILABLE_WALLETS`, a JSON array of `{id, name, type?, currency?, accountHint?}`. The model returns `wallet_id` and `transfer_to_wallet_id` directly, and the backend checks the ids against the provided list (`apps/backend/internal/extract/wallet_resolver.go`) in this order:
  1. The client-locked wallet, when exactly one wallet is linked to the notification app (`lockedWalletId`).
  2. The only wallet, when the candidate list has one.
  3. A valid `wallet_id` from the model (it must be in the provided list).
  4. A fallback that merges `wallet_hint` and the notification body, then tries an `accountHint` match, a whole-word name match, a substring, and token overlap.
  5. `walletId = null`. The phone then applies the user's default wallet from `profiles.preferences.default_wallet_id` when set (`apps/mobile/lib/wallets/default-wallet.ts`); otherwise the user picks in Review.
- **Currency.** Text and receipt extraction do not ask the model for currency. The currency comes from the resolved wallet (`apps/mobile/lib/wallets/proposal-wallet.ts`). Receipts land on the default wallet, and the user can switch the wallet, and so the currency, in Review. Notifications extract currency from the bank message. If that currency does not match the default wallet, `walletId` stays null until the user picks a wallet in Review.
- **Dates.** Text and receipt prompts get `TODAY: YYYY-MM-DD (weekday), timezone …` from the client clock and return `occurred_at` for "yesterday", "last Friday", "on the 3rd" or a printed receipt date. The backend checks only the format. `packages/core/src/capture/occurred-at.ts` turns it into the transaction date: today, missing, invalid, future or older than 90 days becomes the capture time, and other past days become local noon. Notifications keep their arrival time.
- **Transfers.** Resolution runs twice: the source (`wallet_id` and context) and the destination (`transfer_to_wallet_id` and its hint only). Deposits ("deposited cash to bank"), withdrawals, top-ups, and explicit "from X to Y" moves are transfers between wallets in `AVAILABLE_WALLETS`, not income. The model uses wallet names and types to infer direction (cash to bank for a deposit).
- **Notification routing.** Each wallet may link one launchable Android app (`notification_package` on `wallets`). Notifications from unlinked apps are captured for debug but not queued. Candidate wallets are narrowed by package before extraction, and ambiguous same-app wallets may create proposals with `walletId: null` for Review (`apps/mobile/lib/ai/run-extraction.ts`).
- **Notification prefilter.** `apps/mobile/lib/notifications/notification-filter.core.js` stays on-device and requires a money-amount signal and a transfer signal before a model sees an alert. Test suite: `pnpm --filter moni test:notification-detection`.
- **Receipt images.** The Android ML Kit document scanner (`apps/mobile/modules/moni-document-scanner`) produces a normalized JPEG of at most 1024 px (`apps/mobile/lib/receipts/normalize-scan.ts`). `apps/mobile/lib/ai/client/image-payload.ts`, the phone's `encodeImage` for `@repo/ai`, base64-encodes it (with a defensive downscale) or sends the Storage URL if it is already uploaded. A cancelled or empty scan never reaches the queue. The backend extracts the amount, the Shop or note line, the item list, a catalogue category and the item count. The phone assigns the default wallet and its currency.

## Chat routing

Routing is heuristic and on-device, with no model call for most messages:

| Input | Route |
| --- | --- |
| Photo attached | Always extract |
| Any text while conversing: Moni's latest turn is an answer, a question or an open split or category draft from the last 30 minutes, with the agent on (`isConversing`) | Analyze. Moni hands a new spend back with `hand_to_add` (the phone runs the text extraction, the web points to Add) |
| Question-like text (`?`, how/what/am I/show/list/will/…) without amount | Analyze |
| Question about afford/forecast/payday/subscriptions/owe, even with an amount | Analyze |
| Starts with how/what/why/when/where/which/who and ends with `?`, no paid/bought/spent at | Analyze, even with an amount ("Why is Transportation RM78 over?") |
| A question Moni wrote (a Moni noticed card) | Analyze, never the clarify step (`forcedIntent: 'analyze'`) |
| Amount (`RM12`, `RM 12`, `12 rm`, `$12`) or merchant verbs | Extract; with a question, clarify chips |
| Default text | Extract. If `skipped`, retry analyze. If both fail, clarify with chips |

Tests: `packages/core/src/chat/__tests__/routing.test.ts` for the table, `packages/core/src/chat/__tests__/conversation.test.ts` for conversing. Every agent message carries the open split drafts as data lines (`openSplitContext`).

The snapshot builder is `buildChatSnapshot` in `@repo/core` (`packages/core/src/chat/`). It computes deterministic metrics from transactions, budgets and pending proposals, plus the [finance facts](#finance-facts), and never sends raw transaction rows to the model.

- Each snapshot is keyed by ISO currency. The clients and the chat prompt never sum, compare, or infer a first or default currency across keys. Rows without a currency are skipped and logged, never defaulted.
- `pendingProposals` is a count plus expense and income totals per currency. A proposal takes its wallet's currency, and text and receipt proposals without a wallet are left out because their currency is a placeholder.
- `calendarMonth.dailyPaceVsPreviousMonthPct` compares average daily spend with last month. It is `null` before day 7 and while one expense is over half of month-to-date spend, so rent on day 1 never reads as a forecast.
- `rolling30.deltas.*PctVsPrior` is `null` when the prior 30 days are empty.

**Chat bench.** `pnpm --filter moni bench:chat` runs offline as part of `pnpm --filter moni test`. Its fixed ledger (`apps/mobile/lib/ai/chat/bench/fixture.ts`) has MYR, SGD and USD: rent on day 1, a refund, a transfer, MYR salary, rent and Netflix series with confirmed balances, a stale SGD balance and irregular USD freelance income, plus generated salaried and gig-worker MYR ledgers with daily spending. `apps/mobile/lib/ai/chat/bench/cases.ts` holds 32 questions with the snapshot facts each answer rests on, and each question gets its own snapshot so an asked amount reaches the forecast. `apps/mobile/lib/ai/chat/bench/grounding.ts` fails a reply that cites a number not derivable from one currency's snapshot, or a sum across currencies. The `chat` eval suite sends the same questions through the real chat service and model and scores the replies with that checker plus style gates (at most 90 words, no leaked field names like "null" or "snapshot"). Run it after changing the chat prompt, snapshot or model.
