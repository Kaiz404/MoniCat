# Redesign v2: the design spec

The phone app is built to the Redesign v2 design on the claude.ai design canvas. This file maps each screen to its boards, states the rules every screen follows, and lists where the app differs from a board on purpose. Read it before you build or change a phone screen.

## Authority

1. The canvas boards in [Boards by area](#boards-by-area) are the spec for layout and copy.
2. [`redesign/tokens.md`](redesign/tokens.md) holds the measured values: colour, type, chrome, components, charts, motion, haptics and sounds.
3. [`redesign/glossary.md`](redesign/glossary.md) holds the words to use and the banned words.
4. [`DESIGN_SYSTEM.md`](DESIGN_SYSTEM.md) holds the principles under the design and the component kit.
5. The owner's taste, in the owner's words, is [`.claude/skills/moni-taste/SKILL.md`](../.claude/skills/moni-taste/SKILL.md).

Where the app differs from a board on purpose, [Decided rules](#decided-rules) and each screen's section say so, and the app wins. If a board contradicts this file in any other way, ask the owner instead of guessing.

## Read the canvas

- The canvas is https://claude.ai/artifact/8d2qRf6GtxCL9bog1E41fF ("MoniCat Design System", a Design-type artifact). Its **Redesign** page is the phone spec. Other pages: Surface explorations and Customisation (locked boards listed below), Onboarding, Web app, Bill split, Colour explorations, Competitor research, Inspiration.
- The artifact's file project/canvas.json lists every board with its page, position, size and title. A row title is a `title1` note, and its boards sit 260 px below it.
- A board is the file project/<Board>.dc.html. Read one with the Artifact tool, `action: "read"`, the URL and `path: "project/V2H-Home.dc.html"`. Never web-fetch it.
- A board is markup plus a `class Component extends DCLogic` script. Its data sits in `renderVals()`, which the `{{holes}}` in the markup read. Interactive boards keep states in `this.state`, and `data-props` pick variants.
- Numbers on boards are sample data: user Kai, Wed 14 Oct 2026 2:06 pm, wallets Maybank RM2,281.80, Touch 'n Go RM86.40, Cash RM63.60 and Wise $120. Never hardcode them.
- The owner's machine has a local mirror in `~/.local/share/moni-canvas/`: board sources in `~/.local/share/moni-canvas/artifact-files/project/`, a render of every board in `~/.local/share/moni-canvas/renders/r6/all/`, a renderer in `~/.local/share/moni-canvas/tools/render/`, and the generators that hold the exact values of the locked boards (`~/.local/share/moni-canvas/surface-r7/`, surface-r8 and custom-r1 beside it). The canvas wins over a stale mirror.
- Owner feedback arrives as canvas comment threads. Read them with the ArtifactComments tool before you start an area. An open thread overrides this file.
- Rejected options live on the [MoniCat Design Archive](https://claude.ai/artifact/QnigFSsS4UvYf7wNAYdWA7) canvas. Ignore it, the Research page (`R-*`, `D-*`), Inspiration and any board not listed below.

## Boards by area

Board titles on the canvas mark the chosen variant.

| Area | Boards | App |
| --- | --- | --- |
| Foundations | `V2F-Components`, `V2F-Bible`, `V2F-Nav`, `V2F-Motion`, `V2F-Feel`, `V2F-States`, `V2F-Dark`, `CG-Guide` | `apps/mobile/components/ui/`, `apps/mobile/components/nav/` |
| Home | `V2H-Home` (as built), `SX7-20` and `SX7-21` (the Mint field and rings hero), `V2H-HomeFirstRun`, the "v2 · Wallet cards (locked)" row (`XW-WalletCardStyle-Final`, `-Final-Dark`, `-Final-Types`, `XW-WalletCards-Reorder`) | `apps/mobile/app/(tabs)/index.tsx`, `apps/mobile/components/home/` |
| Spent by category | `SX7-31`, with `SX7-40` to `SX7-56` for data sizes, periods, the menu and dark | `apps/mobile/components/home/category-spend-card.tsx` |
| Customisation | `CU-C2`, `CU-Textures`, `CU-Wallets`, `CU-EW` (variation A), the Appearance row on `V2H-Profile` | `apps/mobile/components/home/appearance-drawer.tsx`, `apps/mobile/components/wallets/` |
| Moni chat | `V2H-MoniPlacement`, `V2H-AskMoni`, `V2H-AskMoniAnswer`, `V2H-ChatHistory`, `V2H-ChatEmpty` (A) | `apps/mobile/app/chat.tsx`, `apps/mobile/components/chat/` |
| Account | `V2H-Profile`, `V2H-Wallets`, `V2H-WalletDetail`, `V2H-WalletForm`, `V2H-Merchants`, `V2H-Permissions`, `V2H-Login`; wallet pages from `SX8-01` to `SX8-16` | `apps/mobile/app/profile.tsx`, `apps/mobile/app/wallet/`, `apps/mobile/app/wallets.tsx`, `apps/mobile/app/(auth)/` |
| Activity | `V2A-Activity` (without its chart), `V2A-ActivityMenu`, `V2A-TxnDetail`, `V2A-TxnDetailEdit`, `V2A-CategoryPick`, `V2A-Categories`, `V2A-CategoryForm` | `apps/mobile/app/(tabs)/activity.tsx`, `apps/mobile/app/transaction/`, `apps/mobile/app/categories/` |
| Capture | `V2A-Capture`, `V2A-CaptureFlow-VA`, `V2A-CaptureType`, `V2A-CaptureTypeDuplicate`, `V2A-CaptureSay`, `V2A-CaptureSayHeard`, `V2A-CaptureSayDenied`, `V2A-CaptureScan`, `V2A-CaptureScanAdded`, `V2A-CaptureScanFailed` | `apps/mobile/components/nav/capture-chooser.tsx`, `apps/mobile/app/transaction/new.tsx`, `apps/mobile/app/capture/` |
| Review | `XA-Review`, `XA-Notification`, the `review-r1` board (the card's shape and map) | `apps/mobile/app/review.tsx`, `apps/mobile/components/review/` |
| Budget | `V2P-InsightsMonth` (the tab root), `V2P-BudgetDetail`, `V2P-Spending` and `V2P-Spending-dark` (a category's payments), `V2P-SpendingMerchants` (its merchants), `V2P-InsightsStates`, `V2P-BudgetEdit`, `V2P-BillDetail`, `V2P-AmountPage`, `V2P-PlanStates`, `SX7-111` (the calendar), `SX8-03` (the category page, without its a-day tile) | `apps/mobile/app/(tabs)/budget.tsx`, `apps/mobile/app/budget/`, `apps/mobile/app/bill/` |
| Debts | `V2P-Debts`, `V2P-DebtDetail`, `V2P-DebtNew`, `V2P-DebtsEmpty`, `V2P-DebtSettle`, `XD-DebtsFilter-B`, `XD-RecordNoWallet-A`, `XD-SettleNoWallet` | `apps/mobile/app/(tabs)/debts.tsx`, `apps/mobile/app/debt/` |
| Map | `XM-Places`, `XM-Detail`, `XM-Empty` | `apps/mobile/app/map.tsx`, `apps/mobile/app/place/[id].tsx` |
| Onboarding | `OB5-01` to `OB5-19`; the **As built** row (`OBB-1` to `OBB-4`) shows the phone flow | `apps/mobile/app/(auth)/`, `apps/mobile/lib/onboarding/` |
| Evening summary | `OB-C1` to `OB-C5` | `apps/mobile/app/summary.tsx` |
| Bill split | the Bill split page (A1 to A5, C4, S02) | `apps/mobile/app/transaction/[id]/split.tsx` |
| Type | `XB-Type`: Funnel Display for everything | font loading in `apps/mobile/app/_layout.tsx` |
| Brand | `XB-Brand9C`, `XB-Kit1-Guidelines`, `XB-Kit3-InApp` (`XB-Kit2-Assets` is marketing) | `apps/mobile/components/brand/`, `apps/mobile/scripts/brand/`, `apps/mobile/app.json` |

## Navigation

- Tabs: Home, Activity, the +, Budget, Debts. The + opens the chooser sheet: Type it, Scan a receipt, Say it, Ask Moni. Choosing one slides its page in from the right. The sheet covers the tab bar. The web's Add offers Type it and Ask Moni under the same names.
- Moni chat is a pushed page, reached from the Home ask box and the + sheet. Home and Activity have no Moni header button, and their top right stays empty.
- Profile is pushed from the profile button at Home's top left. Review is pushed from Home's review block, notifications and chat. The map is pushed from Home's Where you spend card.
- **Waiting captures show twice over.** While captures wait, the Home tab carries their count in a lilac circle, the Review block's colour, so the app icon's badge leads somewhere. Android badges the icon only while a notification is shown: a capture's own notification goes when it is answered in the app, and when the user leaves with captures waiting and none shown, a silent "3 captures to review" goes up (tap opens Review). Swiped away, it returns the next time they leave.
- Budget and Debts are separate tabs. Debts never appear on the Budget tab, except inside what is left (D1).
- Every period, sort and view mode is saved on the account (`view_prefs` in the profile's preferences; keys and defaults in `packages/types/src/view-prefs.ts`; taste rule L14). A pick survives a restart, sign-out and reinstall, and the phone and the web share it. It saves at once with no toast. An unknown stored value reads as the default. Search text and filters are never remembered.

## Rules every screen follows

- **One main currency** for headline numbers: Home's hero and net worth, Budget, Debts totals, charts and day totals. Lists show rows in every currency, each in its own: Activity, Recent, a wallet's page, the category and merchant lists. Never convert or sum across currencies; a foreign row is listed but never counted in a main-currency total. Paid with offers every wallet, main currency first, and an entry takes its wallet's currency.
- **One progress style:** full Coral with "RMx over" when over budget. Never a pace tick or a bar past 100%.
- **Editing:** existing values edit in place with the system keyboard. New money uses the amount page. Fixed sets (category, wallet, date) use picker sheets.
- **One field style:** every picker field is the capture field (Sand, 60 tall, a 32 bubble, label over value, chevron) and every typed field is a `TextTile`, on every form (#84).
- **Amount page fields** (#267, #268): a text field never shares a row with a picker. While a text field is typed in, the keypad steps aside and the button rides above the keyboard. A field at rest shows its value once, from the start, cut at the end. A bill name over 30 characters stays whole and the button reads **Shorten the name**.
- **Compact pickers:** a month, a year or a day is picked from a grid a page at a time, with arrows between pages, never from a long radio list. A cell that can't be picked stays empty so the grid keeps its shape (#141, #142). `apps/mobile/components/sheets/grid-picker-sheet.tsx` draws it.
- **Rows:** transaction rows have no chevron and no ⋯. Press feedback, plus a hold for Edit category, Change wallet, Delete, and Make it a bill on a payment that can become one (#136). Delete is also the detail page's header trash button.
- **See all** on a pushed page pushes a deeper list (`/transactions`, 20 a page) under that page, so Back returns there. It never jumps to the Activity tab.
- **Visible affordances:** anything tappable looks tappable. Long press and swipes only repeat visible controls.
- **First screen:** the key content of every tab root sits above y 744 on a 390 × 844 phone.
- **No clutter:** no restating sentences, no status chips that repeat a number, no chart readout rows, no legends, no gesture hints.
- **Short sheet copy:** a sheet has its title and at most one short line under it.
- **Confirmations are bottom sheets**, destructive ones included, never pushed pages laid out as forms.
- **Unsaved changes ask before leaving** (#264): leaving an edit or create page with changes opens **Discard changes?** with **Keep editing** (the default) and **Discard**, and no Save. A value changed back asks nothing; saving or deleting leaves without asking. Moni chat's draft cards never ask. `useDiscardGuard` does it.
- **No middle-dot separators:** never join two pieces of text with " · ". The glossary's Formatting list says which form each case takes, and `lint:copy` fails on the dot (#76). The boards still draw it.
- **No dot status chips:** say a status through the title, weight, colour or an icon. `StatusText` says one; the 20-tall meta pill (To review, Not mine) is the only pill, and it has no dot (#85).
- **Pinned actions:** a detail page's main actions sit in `PageActions`, the bar pinned under the scroll, never as buttons inside the content. A state change swaps what the bar holds in place. A toast rests 10 above the bar. The destructive action is a 44 icon button at the header's right that asks in the confirm sheet. The bill and debt pages share one structure: header with that button, hero, fields, switches or quieter actions in one card, history, then the bar.
- **Approvals:** AI writes to the ledger without Approve only for routine alerts, announced by the Added automatically notification on Android. Lists and the transaction's page mark these rows with a small bolt on the category bubble's corner, with no words in the list; the page also says "added automatically". The Review card's Don't ask about similar is a quiet Sand pill button carrying the same bolt, filled when on, so the user meets its meaning there. The words are Approve and Not mine everywhere. A capture has no third answer (#69).
- **Category colours everywhere:** a category icon is Phosphor Duotone and wears its category colour on every surface.

## Screens

### Home

- **Field.** A Mint field fills the top of Home behind the header, the hero and the wallet cards. Its bottom edge is flat, with corners that curve down into the sides, so the Cream sheet below starts with a rounded top. The field is a quiet gradient within one hue with a fine grain. In dark mode it stays green over near-black. The user's theme and background recolour and texture it (see Customisation).
- **Header.** The profile button and greeting sit on the field, with the period dropdown top right. It sets the hero only.
- **Periods.** The hero and Spent by category offer one list: Today, 7 days, 30 days, This month, 90 days, 1 year, All time (`SPEND_PERIODS` in `@repo/core`). The hero opens on 30 days and Spent by category on 7 days until the account picks another. A period covers the same days on both (`periodDays`): 90 days is the 13 calendar weeks to this one, 1 year the 12 calendar months to this one, This month the 1st to today, All time from the first spend. Spending with no category is its own slice, "No category".
- **Rings hero** (`HR2-A`, #266). One concentric ring per category spent on, up to six, thinner as there are more. From seven categories the top five keep rings and the rest share an Other ring, always last. The biggest is outermost, and each arc's length is its share. Nothing spent shows one faint ring and RM0. A finger on a ring shows its category and amount where Spent sits and fades the others; the pick holds after the lift, and a tap again, a tap elsewhere, a scroll, a new period or leaving Home brings Spent back (#284). To the right: Spent with a chevron, the amount, and the top three categories. That whole side is one button: it scrolls to Spent by category, sets that card to the hero's period and opens its full list. This is the one place a chart changes another chart's filter. `heroRings` in `@repo/core` is the rule both apps draw. No "left for today", no daily limit, no transaction count.
- **Wallet strip** on the field, under Net worth: fixed-size cards in each wallet's solid colour, with a type badge, the full name on up to two lines and the balance. Main-currency wallets first, then a thin divider, then other currencies in their own money. A New wallet tile ends the strip. Hold a card and drag to reorder, or use Reorder on Wallets; one order serves both, and no card crosses the currency divider. A wallet colour may echo a category colour; six more are wallets' alone (tokens.md § Customisation).
- **The sheet**, in order: ask box, Review block (while captures wait), the quiet-source alert, Recent, Spent by category, Where you spend, bills, check-in. A section's title and its control sit above its card; Where you spend's card is the map itself, edge to edge, and a tap on it opens the map without moving. A section head's link (See all, Edit, Open map) is plain words with no fill when pressed.
- **Spent by category.** Stacked bars in category colours, the biggest category at the bottom of each bar, with its own period picker. Buckets: Today by eight three-hour blocks; 7 days by day; 30 days and This month by calendar week, Monday to Sunday; 90 days by 13 weeks; 1 year by month; All time by month under 12 months of history, else by year. Never more than 13 bars. The card opens with nothing picked and lists the whole period. A tap on a bar picks it and fades the others; a drag moves the pick bar to bar with a tick each, and the pick outlasts the finger. A vertical swipe scrolls the page. The pick clears on the x, a second tap, a scroll, a tap outside the card or Home losing focus. A bar still to come can't be picked. The card keeps its size as the pick moves. The list shows up to 6 rows, else the top 5 and **Other, N more**. A bar over 3 times the next one breaks and carries its amount.
- **First run** (`V2H-HomeFirstRun`): no wallets and no transactions shows the setup tiles.
- **Daily habit.** The evening summary notification and Review carry the habit ([`redesign/engagement.md`](redesign/engagement.md) § Core loop). Home has no button for it.

### Activity

Activity has no chart. It lists every transaction under a filter row (Dates, Type, Wallets, Categories, each opening a sheet; Categories lists the picked type's, and goes while Transfers is on), with search over every row and pages of 20 with Newer and Older. The dates are all time by default. Select sits beside To review in the header; the hold menu gains Select, and the selection bar takes the tab bar's place.

### Moni chat

- The Home ask box and the + sheet's Ask Moni continue today's latest chat, else open a blank one. **New chat** in the header (beside Past days, hidden while the chat is blank) starts a chat with nothing earlier sent to Moni (#283). **Past days** lists every chat under the day it began, titled by its first question.
- A capture becomes a draft card that settles with **Approve** or **Not mine**. A question gets an answer card whose figures come from the ledger and whose caption is the model's reply.

### Capture

- **Type it** (layout D of `FL-Fields`): Merchant (Paid by for income) and Category each on a full row, then Paid with (Into for income) and Date, then Location and What for each on a full row. What for is the payment's own name, and is optional. A transfer keeps From and To in one row, then Date and What for. Every value is 15/20 600 and never shrinks or splits mid-word. Check and approve and the transaction detail tiles use the same rows (`FieldGrid`).
- **Location** shows for an expense or income and reads the place saved with the entry: the phone's position where permission is already granted, the wallet's app allows location and the entry is dated today; else **Add place**, or **Not saved** once the user turns it off. An X in the chevron's slot takes a place off. A tap opens **Choose a place**: a map under a fixed centre pin with Google's shops and a my-location button, the selected place, search, then a list. With no query the list is **Near you**, the user's own places within about 500 m of the map's centre. Typing lists the user's places from the first letter, Google's from the third, then the phone's geocoder only when Google has nothing. Only **Confirm** saves a place; **No place** saves none. A pick fills an empty Merchant with the shop's name.
- **Google's terms:** Moni keeps a Google place ID, saves a Google place under the user's own words (the merchant, else What for), never Google's name, and keeps Google's coordinates at most 30 days. The phone's position replaces them when the phone is within 150 m. The page never asks for location; the my-location button asks once, because the user pressed it.
- **Been here?** At a place the user has paid before, the Location field offers the shop with a Mint check that fills the shop, its usual category and the place. It goes once the user picks a merchant or a place.
- **Scan a receipt** uses the ML Kit document scanner instead of the in-app camera the board draws (D11). While Moni reads, the receipt is large with the cat on top reading along (#52).
- **Say it** listens on the phone. A compact **Start over** under the hint clears the words and restarts the mic; it stays inactive until Moni has heard something. When no run of the spoken words gives the amount Moni read, the hint reads "Moni heard RM9.80".
- **The check page** after Scan or Say it reads like Type it: the amount in place, the same field rows, with one **Shop or note** tile in place of Merchant and What for. After Say it, a Type field corrects a payment to money in or a transfer, and a transfer shows From and To in place of category and place. The receipt thumbnail sits beside the amount over "Receipt, 3 items", cropped to the middle of the photo (#53). Approve adds the row straight to the ledger; nothing from Scan or Say it waits in Review.

### Review

- The deck deals the oldest capture first, by when the payment happened (#129). A notification tap puts its capture on top. The phone has no sort control.
- The card has a bank card's proportions stood upright (height 1.586 times its width, clamped to the deck). A still Google map of the capture's spot runs across its top, pinned in the card's category look, 48 to 160 tall; under 72 the pin is its dot alone. Tapping the map opens the place sheet at that spot; the pick renames the place line (the merchant stays), and Approve saves it. A round button beside the map's own takes the place off in one tap, with Undo in the toast. The whole card swipes, map included. Swipe right Approve, left Not mine; there are no buttons, and a badge comes in from the edge with the drag.
- A card with no place keeps the header, at the map's height: **No location captured**, or **No location** once the user takes the place off, over an **Add place** button. The whole header opens the place sheet: at the capture's own spot if it had one, else with nothing picked near the last payment at that merchant, else near the last payment anywhere. On a card too short for both, the header goes before **Don't ask about similar** does.
- A pick is remembered (`place_memories`): the next capture from that merchant within 1 km, or from any merchant within 60 m, starts at that place, and so does a routine alert Moni adds by itself.
- Under the source, an older capture's time adds how long ago it was, after a comma: "Mon 12 Oct at 8:48 pm, 2 days ago" (#130). Today and Yesterday get none. A capture with a place shows it on its own muted line after a map marker (#131). The line runs to the card's edge, under "Seen before" and not beside it, and a longer place wraps to a second line; coordinates alone read "Finding the street", then the name or "Pinned place".
- **A payment has its own name and a merchant.** The pencil on the card and on the transaction page names that one payment ("Launch week ads"); emptied, or typed as the merchant's name, it shows the merchant again. A list row reads the name first, then the merchant in place of the category: "Launch week ads", "Facebook, Maybank". Top merchants and every count go by the merchant. Transfers and balance corrections have no merchant.
- **The Merchant row** opens **Who did you pay?** (Who paid you? for income): search, the user's merchants with how many payments each has, and a row that adds a new one. A pick closes the sheet. On a bank alert the sheet also has **Always for FACEBK**, on to start, and Done: on, the name goes to every payment the bank writes that way, past and future, with Undo; off, only this payment changes. The bank's text stays on the payment, so Moni's rules still match the next alert. On the card the row takes its room from the map; where that would cost the map, the evidence or **Don't ask about similar**, the row is left out, and the transaction page has it.
- A **Type** row opens a Type sheet (Expense, Income, Transfer); a new type clears the category, and on a corrected capture **Don't ask about similar** hides, because a rule keeps no type.
- A likely duplicate adds **Same payment**, or **It's a transfer** for the other side of a transfer, next to "Approve keeps both". A capture read as a transfer adds **It's spending** or **It's income**. **Don't ask about similar** starts ticked, and hides while a warning shows and on a transfer. Only a ticked box the user could see saves a rule.
- **Recently reviewed** lists the last 30 days of decisions by day under All caught up, and folds into one control under the deck while captures wait (D6). **Added for you** shows under All caught up and Nothing to review. The Don't ask about similar rules list with **Ask again** sits under Recently reviewed (#78).

### Transaction and categories

- Transaction detail tiles (`FL-Fields` D): Category on a full row, then Wallet and Type, then Source on a full row. A transfer keeps From and To, then Type and Source.
- Only notification rows captured by recent builds keep the bank alert, so older rows show the currency alone under the amount.
- Categories: one flat set of 20 expense presets (#170). Each user orders and hides categories from Reorder on Categories, as on Wallets. Edit category has a header trash button that deletes after the confirm sheet; underneath it is a soft delete, so transactions keep the category. An income preset pushes its rows for this month as a list.
- The category sheet's **Debt payment** opens the Debts tab, where the person is chosen. Up to three categories Moni guesses lead the grid, each with a small Deep mint sparkle at its tile's top right (taste rule V5), only while nothing is picked or searched (#128, #168).

### Budget

- **Month view.** The spending ring on Cream (tokens.md § Spending ring), what is left after bills and debts due (D1), bills with **Add a bill**, By category and Top merchants for the chosen month, and the Where you spend card. There is no Reports page and no average spend a day.
- **Spent in the month** says left or over once, in the ring's middle, with no line under the ring.
- **By category** is the one list (D9): every category spent in or budgeted, most spent first. The right column is always what was spent. A budgeted row's bubble also wears its budget ring, with what is left or over as a line under its name; an unbudgeted row has its plain bubble and no second line (#269). A row opens its category page (`/budget/[categoryId]`), where the budget amount or **Set a budget** edits in place. That page opens on one card in the category's solid colour, the same as its payments page: the amount, the month and count, a large bare glyph, then the budget. With none it holds **Set a budget** and **Ask Moni** side by side; with one, the bar, what is left, the days left and **Budget RM450.00**, which edits it. **Edit** at the header's right opens Edit budgets for every category.
- **Edit budgets** draws the budgets on the Budget tab's ring, never a second chart (D12). The monthly total sits in the ring's middle and edits in place, with one line under it. The web uses the same geometry (`ringSegments` in `@repo/core`).
- **Calendar** (`SX7-111`): a square grid, Monday first, six rows. Each day's tile fills from the bottom in its categories' colours, full at twice the daily pace (the monthly budget over the month's days; with no budget, the average spend a day over the last 30 days). Each day with spending has an amount pill, Coral over the pace. A day with nothing spent gets a tick, and bills due show as their category icons. Below the grid: the picked day's date, total and one line against the pace, up to three payments and a link to all of them. No rings on the calendar.
- **Lists under Budget:** a category page's See all and a calendar day's link push `/budget/spending`. Its total sits on a card in the category's solid colour with a large bare glyph, so it never reads as one of the payment rows under it; a day's page, which has no one category, uses Sand. The merchant count beside Top merchants opens `/budget/merchants` for that month (#50), and on a category page only that category's merchants. Naming bank codes is Profile's Merchant names at `/merchants` (#140).
- **Ask Moni to suggest** (D13, #80, #139): under the ring on Edit budgets, and **Ask Moni** on the card of a category with no budget. Both open Moni chat with the request in today's thread. From Edit budgets Moni asks which budget, with the monthly total and five categories as quick replies. Moni then asks one to three questions as chat messages with quick replies, and ends in a draft card ("Moni's suggestion for Food", the amount editable in place, the three months' average, Moni's one line). **Set budget** saves it; from Edit budgets **Use this amount** goes back to the page's draft. No board draws this yet.

### Debts

- The hero only reads (D14): the net number, then a two-part bar sizing owed against owe with Owed to you and You owe at its ends.
- The list shows each debt as its own row under **Records** (D15): who, what is left, and its note or else when it started. Record a debt always makes a new debt; Lend more and Borrow more on a debt's page add to that one. There is no per-person page.
- Two pickers tick several choices, as Activity's wallet filter does (#135): **Show** (Owed to you, You owe) and **Status** (Open, Settled and written off), every choice ticked at first.
- A debt can move no money: **Money didn't leave my wallet** is the first and default choice in Lent from (Borrowed into for I owe them). The field then reads Wallet: Not used, and the row says Noted instead of Lent. Paying such a debt back starts with Paid into empty, with **Money didn't reach my wallet** first.
- The debt page's header button is Delete (#133): it removes the debt, every entry on it and their wallet rows in one write, with Undo. Write off sits in the actions card. Each History amount edits in place with its wallet row (#138); it can't leave less than nothing owed, and a written-off debt keeps its amounts.
- No Coming up section. A debt keeps its due date and reminder. Remind, on the debt page only, opens the Android share sheet.
- Record a debt is a button card under the overall card.
- `V2P-Debts` and `V2P-DebtsEmpty` still draw People, and `XD-DebtsFilter-B` single choices; the rules above win.

### Bill split

The Split sheet's two ways are capsule rows on the sheet, as the + chooser draws them (taste rule L5). The split page keeps the bill card in Items too. In Evenly a person's row taps them out of that bill ("Left out") and back. A face tapped first in Items is that person's turn: the pinned bar reads "Ben's turn" with Done. The transaction page lists Owes you under the links card, and the debt page lists the bills above History.

### Wallets

- **Wallets** lists rows (type and alerts lines), each bubble the wallet's card colour. Reorder in the header gives each row a handle, with Done pinned. The net worth chart offers 1M, 7D, 30D, 90D, 1Y and All, with Total and By wallet (each wallet in its bubble's tint, no key). 1M is the calendar month so far.
- **A wallet page** is for looking: a band in the wallet's colour and finish, the balance, its chart and its transactions, 20 a page with Newer and Older. The chart opens on 1M; Earlier and Later step it a window at a time (#11). The balance corrects in a bottom sheet that says saving adds a correction transaction. The name edits only on Edit wallet, where the balance edits too.
- **Edit wallet** (`CU-EW` A): the name, type and icon show once, on a big card edited in place, then a Colour row and a Finish row. The balance is typed on the card like the name and waits for Save changes, which adds the same correction transaction with Undo. A wallet linked to an app wears that app's icon everywhere a wallet shows its icon, else its type glyph. The wallet's Alerts section is the one home for its linked app: any launchable app with its icon, capture health ("Last captured 3 hours ago"), **Report a missed transaction** (opens Type it; only saving counts the miss), location per wallet and the account hint. **Use as default** sets the wallet captures fall back to. Delete is a header trash button.

### Profile and account

- Sections: Main currency, MONEY (Wallets, Categories, Merchant names), MONI (Evening summary, Moni's tone), APP (Appearance, Sounds, Report a problem), ON THE WEB (Scan to sign in), PRIVACY AND DATA (Permissions, Export data, Import data, Privacy policy, Terms, Delete your account), then Sign out, then the version.
- **Version** is one quiet line under Sign out, "Version 1.0.0 (d54f7e4) from 3 hours ago" with the commit and the age of the running code, over **Check for updates**. A found update downloads there and the button becomes **Restart to update**; nothing restarts by itself. A tap on the line, which nothing hints at, copies the version, commit, update, runtime and channel. With none found the toast says "No new update for this version", never "up to date": an install that needs a new native build gets the same answer.
- A 44 theme button in the header (moon in light, sun in dark) flips light and dark, and the new theme opens as a circle from the tap. System is offered in the Appearance sheet (#251).
- **Main currency** opens a sheet titled "Main currency" with one line saying the whole app uses it (#75).
- **Moni's tone** (#66) is a sheet of Friendly, Straight to the point and Playful (`preferences.moni_tone`). With none picked Moni answers Friendly. The names are placeholders until the owner names the tones.
- **Evening summary** (#158, #163) is a sheet of Every day, Every 2 to 3 days and Weekly plus the time, default 9:00 pm (`preferences.habit_rhythm`, `habit_reminder_time`).
- **Export data** has no subtitle. It holds wallets, categories, budgets, debts and transactions, and opens the Android share sheet.
- **Import data** chooses a file. A MoniCat export goes straight to **Check the file**, with the counts of new rows and rows already here per table. Any other CSV first goes through **Match columns**. Nothing is written before the check page's button.
- **Delete your account** (#56, #74) opens a sheet: one line ("Everything MoniCat keeps for you goes for good, on every device."), an **Export data first** text button, and Type DELETE to confirm, with Cancel and Delete my account pinned. After deletion the phone signs out with the toast "Your account is deleted".
- **Scan to sign in** opens a camera page; a scanned code opens "Sign in on <browser>?" with Cancel and Sign in. A lapsed or used code offers Scan again.
- **Report a problem** and each AI answer's **Report this answer** flag (#195) write to `reports` with the app version, build, Android version, phone model, route and, on Android, how capture stands. Neither sheet says what it attaches (taste rule C3). Report a problem takes up to four photos under the words: an Add photos row, then equal 3:4 frames with a remove button each, the next one to fill dashed, and a tap opens a photo full screen. One toast, "Report sent".
- **Capture sources** (titled Permissions, `V2H-Permissions`): one switch per phone permission. **Keep capture running** holds the Battery switch and, on Xiaomi, Redmi and POCO phones, an Autostart link. Both show a guide sheet first: why, then the numbered taps. The capture log is in Debug tools only.
- **The quiet-source alert** has no board. Home shows a Lemon card in the check-in's style; Capture sources shows a `Banner` in the error tone; Edit wallet's Alerts row reads "Gone quiet". Each carries one fix chosen by cause.

### Sign in

The welcome page is the one way in (#262): the "monicat" wordmark at the top; at the bottom Continue with Google as the one pill, Continue with email as plain text under it, and "By continuing, you agree to MoniCat's Terms and Privacy policy". Continue with email asks the email, Moni checks whether it has an account, then asks the password (with Forgot password, which opens the web's reset page) or a name and a new password. Each page's main button is pinned at the bottom and rides above the keyboard; the keyboard's action key does the same. Google shows no spinner: the pill presses in and dims while Android's account picker is open. No birth month and no age wording (#190): MoniCat is 13+ through the Play target audience and the Terms. A new account of either kind goes into the guide.

### Map

The Where you spend drawer holds Activity’s filter row above the place card ([XM-Places #289](https://github.com/Kaiz404/MoniCat/issues/289)). Dates start at All time and accept presets or custom days. Type, Wallets and Categories use Activity’s choices and multi-select rules. Pins, totals, place details and See all follow the same located transactions in the main currency. All types adds the amounts across types. Home’s preview counts spending only.

Swipe up anywhere in the drawer to expand it, then scroll the list. A downward swipe scrolls back to the first row and continues lowering the drawer in the same gesture.

The empty state's action is **Add an expense**. A build with no Google Maps key draws Sand where the map goes, with the capsule reading **Map unavailable** and no Fit button; the sheet and the place page keep working.

### States

The offline banner shows on the screens that carry `SyncBanner`. Jest covers its state mapping.

### Customisation

A theme recolours only Home's field and the accent key. A background textures the field. A finish styles a wallet's card and band. Profile's Appearance row opens Home with the Appearance sheet up, the one sheet with no scrim, so Home stays live. Dark mode is the sheet's System, Light and Dark control (#251) and Profile's theme button. Theme and background stay on the phone (MMKV); a finish is the wallet's (`wallets.finish`) and is set only on Edit wallet. Values: tokens.md § Customisation.

## Permissions

Moni never fires an Android permission prompt cold (taste rules P1 to P5).

- **Explain first, at the moment.** When the user picks a feature that needs a permission, Moni's sheet shows first: a title and one short line saying what it is for, with Allow and Not now. `askForPermission` (`apps/mobile/lib/permissions/ask-for-permission.ts`) over `apps/mobile/components/sheets/permission-sheet.tsx` does it for the microphone, the camera and notifications. The Play disclosures keep their own sheets: **Where you pay** (`askForBackgroundLocation`, `apps/mobile/components/sheets/background-location-sheet.tsx`), **Catch every alert** (`askForBatteryExemption`, the battery guide in `apps/mobile/components/sheets/settings-guide-sheet.tsx`) and **Let Moni read alerts?** (`askForNotificationAccess`).
- **Android's prompt only after Allow.** Not now, back and a tap outside never prompt.
- **No dead wait after a grant.** Say it starts the recognizer as soon as the microphone is allowed and never waits for the offline speech model.
- **A clear way on after a no.** Say it shows its microphone-off page with Turn on microphone and Type it instead. Once Android stops asking, the sheet's Allow reads Open settings, and Moni reads the answer again when the user is back.
- **A sheet never promises what the next screen lacks.** Its second line names exactly what Android shows next.
- **Moni's AI is not a permission** (#263). It comes with the account, agreed at sign-in. The only in-app mention is Let Moni read alerts?'s line that the alerts Moni keeps go to Moni's AI.

### Location all the time

From Android 10 the in-use prompt never offers Allow all the time, and from Android 11 Android refuses a background request until in-use is allowed. `locationRoute` picks one of three routes, and Where you pay's second line and button follow it:

| Route | When | After the sheet | Second line, button |
| --- | --- | --- | --- |
| `app_settings` | Android 10 and later with location never allowed, or Android no longer asks | MoniCat's App info | "Tap Permissions, then Location, and pick Allow all the time." ("App permissions" on Xiaomi, Redmi and POCO), Open settings |
| `android_page` | Location allowed while in use | Android's page (Android 11+) or prompt (Android 10) with Allow all the time | "Next, pick Allow all the time.", Turn on |
| `allow_prompt` | Android 9 and earlier | The one Allow prompt, already all the time | "Next, tap Allow.", Turn on |

Android has no public intent for an app's location permission page, and an app can't bring itself back from Settings, so the user returns with Back and Moni reads the setting then.

### Every permission the phone app asks for

| Permission | Where | How |
| --- | --- | --- |
| Microphone | Say it, Moni chat's mic, Capture sources | MoniCat's sheet, then Android's prompt |
| Camera | Profile › Scan to sign in | In the page: "MoniCat needs the camera to read the code." with Allow the camera |
| Camera, photos | Scan a receipt, Add a receipt | None: ML Kit's scanner and Android's photo picker run outside Moni |
| Location while in use | Moni chat captures | Never asks; reads it only where allowed |
| Location while in use | Type it's place sheet, Go to where you are | Android's prompt follows the user's tap, with no Moni sheet, because a sheet can't open over the place sheet |
| Location while in use | Where you spend map | The location-off note with Turn on, shown only after a no |
| Location all the time | Capture sources, onboarding's alerts step | Where you pay, then the route above |
| Notification access | Wallets, Capture sources, onboarding | Let Moni read alerts? |
| Battery exemption | Capture sources, onboarding | Catch every alert, then MoniCat's App info (Play allows a budgeting app no direct prompt, #193) |
| Notifications | Evening reminder | "Remind you at 9:00 pm?" sheet |
| Notifications | A bill's Remind me switch | MoniCat's notifications sheet |

## Decided rules

Code and other docs cite these numbers.

- **D1.** What is left this month subtracts bills and debts due, labelled "after bills and RM40 to Mei" (Home and Budget). Nothing says "safe to spend" or an amount a day; the web's Budgets table has no 3-month average.
- **D2.** Budgets show as rings only on the Budget tab. Home's concentric rings are spending by category for a period, not budgets.
- **D6.** Review keeps its history: Recently reviewed lists 30 days, and rows reviewed more than 90 days ago are soft-deleted.
- **D9.** By category is the one budget list; Edit opens Edit budgets.
- **D10.** The dev-only `/debug` route (`apps/mobile/app/debug/`) stays, reachable from Profile in development builds.
- **D11.** Scan a receipt uses the ML Kit document scanner.
- **D12.** Edit budgets draws its budgets on the Budget tab's ring.
- **D13.** Ask Moni can suggest a budget, in Moni chat.
- **D14.** The Debts hero only reads; a debt can move no money.
- **D15.** One row per debt under Records.
