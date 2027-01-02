# MoniCat mobile app

The primary MoniCat client: Expo SDK 58 and expo-router, offline-first through Legend-State observables synced straight to Supabase and persisted in MMKV. Data-layer rules are in [`.cursor/rules/mobile-expo.mdc`](../../.cursor/rules/mobile-expo.mdc); design rules start at [`docs/REDESIGN.md`](../../docs/REDESIGN.md).

## Run it

```bash
pnpm install                # repo root
pnpm --filter moni dev      # Metro, with adb reverse and APP_VARIANT=e2e
```

- Copy `.env.example` to `.env` (Supabase publishable key, AI backend URL, Google web client ID, Maps key), or run `pnpm env:pull` from the repo root. Details: [docs/SETUP.md](../../docs/SETUP.md).
- Expo Go does not work: the app uses native modules. Build and install the dev client with `pnpm --filter moni android` from the repo root, which sets `APP_VARIANT=e2e`; a bare `npx expo run:android` builds the daily app's package. CI also builds a debug APK on a manual run or an `android/v*` tag ([docs/SETUP.md](../../docs/SETUP.md#cicd)).
- Rebuild the dev client after a change to `app.json` plugins, native dependencies, `plugins/`, or a local module in `modules/` (`moni-android-apps`, `moni-document-scanner`, `moni-theme-reveal`).
- Format with `pnpm format` from the repo root. The root `.prettierrc` wraps TSX files at 70 characters and TS files at 100.
- `package.json` turns off Reanimated's `FORCE_REACT_RENDER_FOR_SETTLED_ANIMATIONS`. With it on, Reanimated drops a finished animation's last values on a busy JS thread, and the view jumps back to its first frame. It is a native flag, so changing it takes a new build.

### On Windows (WSL)

- Clone and build on the WSL Linux filesystem, never under `/mnt/c`: Windows paths break Gradle autolinking. Toolchain: [docs/SETUP.md § WSL Android toolchain](../../docs/SETUP.md#wsl-android-toolchain).
- Never mix a Windows and a WSL `expo prebuild` or Gradle run. After switching, run `rm -rf android && APP_VARIANT=e2e npx expo prebuild --platform android --clean` from `apps/mobile`.
- USB: in an admin PowerShell, run `usbipd list`, then `usbipd bind --busid <ID>` once; each session, run `usbipd attach --wsl --busid <ID>`, then check `adb devices` in WSL. On Xiaomi phones, turn on **Install via USB**.
- The phone can't reach the WSL IP, so `pnpm dev` runs `adb reverse tcp:8081 tcp:8081` and Metro on localhost. If the dev client shows a stale LAN URL, force-quit it, run `node scripts/adb-reverse.mjs`, and reopen.
- Over Tailscale with no cable, follow the `moni-device` skill and [docs/SETUP.md § Phone over Tailscale](../../docs/SETUP.md#phone-over-tailscale).

## The phone and its builds

| App | Package | Build | For |
| --- | --- | --- | --- |
| **MoniCat** | `com.monicat.android` (schemes `monicat`, `moni`) | Preview release from `.env`, real AI | The owner's daily use, with real data |
| **MoniCat E2E** | `com.monicat.android.e2e` (schemes `monicat-e2e`, `moni-e2e`) | Dev client, or the test release from `build-apk.sh` | Development and agent tests on the e2e user |

- `APP_VARIANT=e2e` switches `app.config.ts` to the E2E name, package and scheme. `pnpm dev`, `android`, `ios` and the EAS `development` profile set it, so a dev build never lands on the daily app.
- Drive the phone only through the `moni-device` skill ([`.claude/skills/moni-device/SKILL.md`](../../.claude/skills/moni-device/SKILL.md)). It documents every script in `scripts/device/`: the device lock (`with-device.sh`), the doctor, `build-apk.sh`, `install.sh`, `run-flows.sh`, `parity.sh`, `perf.sh`, screenshots and recordings. The `moni-verify` skill says when each check runs.
- Never run `build-apk.sh` in the main checkout: `expo prebuild --clean` rewrites its android folder, so the script refuses.
- To update the daily app from a worktree, run `scripts/device/build-apk.sh --preview`, then `scripts/device/with-device.sh -- scripts/device/install.sh --preview <key>`. The preview build is re-signed with the EAS keystore, the only key that updates the installed app in place ([docs/SETUP.md § Daily app signing key](../../docs/SETUP.md#daily-app-signing-key)). `install.sh --preview` keeps the app's data.
- For development, install the dev client once with `build-apk.sh --dev`, then run `scripts/device/dev-server.sh` (Metro over Tailscale, real AI, `.env.e2e`). A test run installs the test release over it.

### Releases

- A push to `main` that passes the gate ships itself: an over-the-air update, or a Play internal release when the native fingerprint changed ([docs/SETUP.md § CI/CD](../../docs/SETUP.md#cicd)). By hand, from a clean checkout of the latest main: `scripts/release/android.sh --dry-run`, then without `--dry-run` ([docs/SETUP.md § Play publishing](../../docs/SETUP.md#play-publishing), [§ Over-the-air updates](../../docs/SETUP.md#over-the-air-updates)).
- Every release build is shrunk by R8. Code a library creates by reflection needs a keep rule in `app.json` › `expo-build-properties` › `android.extraProguardRules`, or the app crashes at launch with `NoSuchMethodException` or `ClassNotFoundException`. After a native dependency change, run a release build on a phone before shipping it.
- The versionCode is a Gradle property (`plugins/with-version-code-property.js`), so a new code changes neither the native fingerprint nor prebuild.

### The e2e build and its data

- `EXPO_PUBLIC_AI_API_URL` is empty in the e2e build, so it uses the mock AI client (`lib/ai/client/mock.ts`). The mock answers only the inputs in `lib/ai/client/mock-fixtures.ts`: "paid 6 ringgit parking at KLCC" (Say it and chat), any scanned image, a Maybank "You've spent RM… at …" alert, and "How much on Transport this month". Every other input, and every input in the daily build, is `unavailable`.
- The e2e user (`E2E_EMAIL` in `.env.e2e`) lives on the dev Supabase project. `scripts/e2e/seed.mjs --reset --profile full` writes the canvas sample (four wallets, about 46 transactions, budgets, bills, debts, captures), shifted so its relative days match the boards; `--profile empty` writes nothing. It refuses any address that does not start with `e2e`. `--user onboard --reset --profile new` makes a minutes-old account that gets the guide.
- Maybank links `com.android.shell`, so `adb shell cmd notification post` acts as a Maybank alert.
- The capture log lives in the phone's MMKV, so the seed can't write it; Debug tools clears it.
- The e2e build's Say it has a test field (`capture.e2e-speech`) that stands in for speech.

### Maestro flows

- Flows live in `.maestro/flows/<area>/`. Each starts with `.maestro/subflows/launch.yaml` and carries exactly one seed tag: `seed-full`, `seed-empty` or `seed-any`. `node scripts/codemods/maestro-flows.mjs --check` enforces both.
- `smoke` marks the short suite. `needs-speech`, `needs-posted-alert`, `needs-ai`, `needs-scanner`, `needs-access-off` and `perf` mark flows that `run-flows.sh` leaves out unless you pass that tag.
- `pnpm --filter moni lint:flow-ids` fails on an `id:` that no `tid()` call renders.
- Never take a screenshot while the system photo picker is up: it shows the phone's real gallery.

## Where code lives

| Path | Holds |
| --- | --- |
| `app/` | expo-router routes only. Keep screens thin; no components under `app/`. |
| `components/ui/` | The kit every screen uses ([`docs/DESIGN_SYSTEM.md` § Component kit](../../docs/DESIGN_SYSTEM.md#component-kit)). |
| `components/<area>/` | One folder per feature: `home`, `activity`, `budget`, `debts`, `debt`, `wallets`, `review`, `capture`, `chat`, `profile`, `split`, `map`, `onboarding`, `brand`, `nav`, `sheets`, `providers`, and the rest. |
| `lib/store/` | The phone's mount of `@repo/data`'s store, the write adapter (`lib/store/writes.ts`), headless sync, view prefs, load state. |
| `lib/supabase/` | The Supabase client and the CRUD and command helpers over the store. |
| `lib/finance/` | The Legend adapter over `@repo/core`'s read model: the projection, cached selectors, paging, `useMainCurrency`. |
| `lib/ai/` | The capture queue and processor, extraction, duplicates, and Moni chat (`lib/ai/chat/`). |
| `lib/notifications/` | Notification capture: the prefilter, linked apps, capture health and log, review and evening notifications, battery. Headless-shared logic is in `*.core.js` files (`.cursor/rules/mobile-headless-js.mdc`). |
| `lib/proposals/` | Review decisions, the card's state and fit, pairing, place memory. |
| `lib/capture/` | Capture page logic: duplicates, the entry's place, the place search, `readCapture`, `approveCapture`. |
| `lib/theme/` | Light and dark, the Home look, the theme reveal, the motion clock. |
| `lib/haptics/`, `lib/sounds/` | One function per haptic moment; `playCue` for sounds. |
| `lib/observability/` | Sentry, behind `lib/observability/sentry.ts`. |
| `index.js` | The Android headless tasks, registered before expo-router. |
| `modules/` | Local native modules (installed apps, battery, the capture listener, the document scanner, the theme reveal). |

Shared logic lives in workspace packages, not here: domain rules and read models in `@repo/core`, the synced store in `@repo/data`, the AI client in `@repo/ai`, schemas in `@repo/types`, tokens in `@repo/design`, the cat's art in `@repo/brand`.

## Routes and navigation

- `app/(auth)` holds the signed-out pages; `app/(tabs)` the four tab roots (`index`, `activity`, `budget`, `debts`). Every other route is a pushed root Stack page with no tab bar, sliding in from the right. The auth guard is in `app/_layout.tsx`.
- The tab bar is a custom JS `Tabs` (`components/nav/tab-bar.tsx`, not NativeTabs). `TABS` there is the one list of tabs. The + opens `openCaptureChooser()` (`components/nav/capture-chooser.tsx`): Type it pushes `/transaction/new`, Scan a receipt `/capture/scan`, Say it `/capture/say`, Ask Moni `/chat`.
- A tab must not share its name with a root folder that has an `index`: `/budget` would open the folder's index, not the tab. `components/nav/__tests__/tab-bar.test.tsx` checks it.
- Push typed routes without `as never` or `as any`. `check-types` generates the route types first, so a dead link fails it.
- From a pushed page, reach a tab with `router.dismissTo`. A `push` or `replace` to a tab stacks a second `(tabs)`.
- A See all on a pushed page pushes `/transactions` with `listParams` (`ListScope` in `@repo/core`), never a tab.

## Data

The store, writes and the new-table checklist are in [`.cursor/rules/mobile-expo.mdc`](../../.cursor/rules/mobile-expo.mdc). Points that are easy to get wrong:

- Sync rules (paging, retry, revive, sign-out) live in `packages/data`, never here.
- Sign-in starts sync through `startStoreSync` (`lib/auth/device-account.ts`), in the app and headless. When another account's session ended without Sign out, the store runs `forgetAccountOnDevice` (the same clean-up Sign out runs) before anything shows.
- How a pull pages through a table is in `packages/data/README.md`. The launch asks only for changes, except once a day, when it reads every row and marks rows the server no longer holds as deleted, but never a row with a pending write.
- A failed pull or write retries with backoff; `store.wake` cuts the wait when the network returns or the app comes to the front. A refused write is not retried until the next launch.
- Home and Activity read their first-load state from `useLoadState` (`lib/store/load-state.ts`). A refused read shows `LoadErrorTile`, never a zero or an empty state (taste rule M4). Spending without its wallets never draws RM0.00.
- Each period, sort and view mode is `useViewPref` (`lib/store/view-prefs.ts`), saved in `preferences.view_prefs`.
- Main currency: `useMainCurrency()` reads `preferences.currency`. A new account has none until its first wallet, which starts in the phone's currency (`suggestedCurrency`). Until one is stored, totals count in the oldest wallet's currency (`mainCurrencyOf`). Pickers list every wallet, main currency first (`walletChoices`).
- The default wallet (`preferences.default_wallet_id`, cached in MMKV for headless runs) is where a capture lands when Moni can't tell; Edit wallet's **Use as default** sets it.

## UI

- **Tokens.** Edit values only in `packages/design/src`, then run `pnpm --filter @repo/design gen`. It rewrites `global.css` and `constants/theme-tokens.generated.ts`; `lint:tokens` fails CI on a stale file. Never edit `global.css` by hand and never hardcode a hex in a screen.
- **Classes.** Uniwind `className`, not NativeWind. Use the semantic utilities (`bg-canvas`, `bg-card`, `bg-sand`, `text-foreground`, `text-muted`, `text-ink-2`), the radii (`rounded-card`, `rounded-tile`, `rounded-field`, `rounded-sheet`) and the spacing (`screen`, `section`, `card`, `bubble`, `touch`).
- **Colours in JS** (charts, native props, icons): `useThemeTokens()` from `hooks/use-theme-tokens.ts`. It reads one context that `app/_layout.tsx` fills from the app's one `useCSSVariable` subscription; never call `useCSSVariable` for colours elsewhere.
- **Text.** Import `Text` from `components/ui/text.tsx`; ESLint rejects React Native's. Use a `variant`, or `font-display-semibold` and `font-display-bold` for weight. Android picks a custom font by family name, so `font-bold` would fake the weight.
- **Press and testIDs.** Build new controls on `Press`. Every `Pressable`, `TextInput`, `Switch` and kit control takes `testID={tid('<screen>', ...parts)}` from `lib/test-ids.ts`; `lint:test-ids` enforces it. `Segmented` and `HoldMenu` build theirs from a `screen` prop.
- **Haptics.** Call the moment functions in `lib/haptics` (`keypadTap`, `approve`, `notMine`, `chartStep`, `holdCommit`, …). ESLint rejects `expo-haptics` in `app/` and `components/`.
- **Sheets.** `await openSheet({ kind, ... })` from `lib/sheet/sheet-store.ts` resolves to the kind's result, or `null` when dismissed. One sheet is open at a time. `components/ui/sheet/sheet-host.tsx` renders it, and the bodies live in `components/sheets/`. Open a picker from a `PickerField`. A list inside a sheet uses `SheetScrollView` or `SheetFlatList`, so a drag from its top pulls the sheet down. `scrim={false}` leaves the page above live (the Appearance sheet). `bodyDrags={false}` is for a sheet holding a map: only the header and `SheetDragArea` drag it. `SheetHost` has a `root` layer and a `tabs` layer; the chooser lives in `tabs`, so pages pushed from it draw above it.
- **Toasts.** `showToast({ text, tone, icon, undo, commit })` from `lib/toast/toast-store.ts`. One at a time, 4 s. Undo runs `undo`; leaving any other way runs `commit`. `ToastHost` is mounted once in `app/_layout.tsx`. A hold-menu Delete confirms in the sheet and shows no toast, because an Undo could not restore a row the store has dropped.
- **Unsaved changes.** An edit or create page calls `useDiscardGuard(formChanged(opened, now))` (`hooks/use-discard-guard.ts`). Wrap a save's or delete's navigation in the `leave` it returns.
- **Charts.** The range charts (`components/wallets/net-worth-chart.tsx`, its plot in `components/wallets/balance-plot.tsx`) index their data once with `balanceIndex` and zoom with `useZoom` (`components/charts/zoom.ts`). Paths are built on the UI thread and drawn with Skia, with no React render per frame; draw marks that move every frame with Skia, not react-native-svg. Jest mounts Skia drawings as plain host elements (`jest.setup.js`). The category page and Moni chat use `PaceChart` (`components/charts/pace-chart.tsx`). A held pick (Home's rings, the Budget ring) uses `useHeldPick` (`components/charts/held-pick.tsx`).
- **Icons.** `IconSymbol` for app icons (Material Design), `CategoryIcon` for a category's (Phosphor Duotone).
- **Copy.** UI text follows [`docs/redesign/glossary.md`](../../docs/redesign/glossary.md). `lint:copy` fails on a banned word or format, and `lint:taste` on the taste rules a parser can see.
- **React Compiler.** The hook rules are errors. Older violations sit in `eslint-suppressions.json` ([CONTRIBUTING.md › Lint baselines](../../CONTRIBUTING.md#lint-baselines)). Write derived state or an event handler instead of a `setState` in an effect.

### Brand

- `components/brand/` draws the Cat Pebble mascot and the "monicat" wordmark. `Mascot` takes a `mood` (one of `MASCOT_MOODS`), a `size` and a `variant`: `tile` (the app icon), `light` and `dark` (follow the theme by default) or `mono` (the one-colour cat).
- On a page the cat is a procedural rig (`components/brand/mascot-rig.tsx`) over `@repo/brand`'s `catRig` parts. `alive` adds breathing and blinks, `act` plays a one-shot `hop`, `toss` or `peek`, and `interactive` makes the eyes follow a finger. Nothing moves unless the caller asks, and Reduce Motion stills it. `pnpm --filter moni brand:rig-parity` proves the rig at rest draws the locked art.
- `pnpm --filter moni brand:assets` writes `components/brand/mascot-art.generated.ts` from `@repo/brand` and renders the icons and splash in `assets/images/`. Never edit the cat's geometry here.

### Theme

- `lib/theme/preference.ts` keeps light, dark or `system` (the default) in MMKV and calls `Uniwind.setTheme`.
- Profile's theme button calls `switchTheme` (`lib/theme/reveal.ts`), which uses `modules/moni-theme-reveal` on Android: a screenshot over the window, the theme changes under it, then a circle opens from the tap. Without the module (iOS, an older dev client) the theme switches at once.
- `lib/theme/home-look.ts` keeps the Home theme and background in MMKV and recolours the field and key roles with `Uniwind.updateCSSVariables`. Moving backgrounds run on `useMotionClock` (`lib/theme/motion-clock.ts`) only while Home has focus, the field is in view and Reduce Motion is off.

## Features

### Home (`app/(tabs)/index.tsx`, `components/home/`)

- The field is `HomeField` (`components/home/home-field.tsx`), drawn by Skia from `@repo/design`'s field-art spec and passed as the `Page`'s `backdrop`, so it scrolls behind the header. A moving background splits into three canvases so a frame never redraws the noise.
- The rings hero (`components/home/spent-hero.tsx`) reads `categoryLedger`, `periodDays` and `heroRings` from `@repo/core`. The period comes from `components/home/period-menu.tsx`.
- The wallet strip (`components/home/wallet-strip.tsx`) draws a `WalletCard` per wallet, with the finish from `components/wallets/finish-art.tsx`. Reorder runs on `useReorder` (`components/wallets/reorder.tsx`) and saves through `planWalletOrder`.
- Spent by category (`components/home/category-spend-card.tsx`) draws `categoryBuckets` and `categoryBarChart` with react-native-svg, one `Press` per bar slot.
- The check-in (`components/home/check-in-card.tsx`) runs on `useBalanceConfirmation` (`lib/wallets/balance-confirmation.ts`); Not now snoozes for 7 days.
- The Appearance sheet is `components/home/appearance-drawer.tsx`, sheet kind `appearance` in the tabs layer.

### Activity (`app/(tabs)/activity.tsx`)

- Activity and the map share `useActivityFilters` and `FilterRow`. The map passes its selection to `groupPlaces`, the place page and See all. `MapSheet` scrolls through the drawer travel before the rows. Other sheets use the remaining pull after their list reaches the top.
- `filterActivity` and `groupActivityDays` from `@repo/core` filter and group the rows; the day totals count the main currency only.
- The rows page through `PagedTransactions` (`components/activity/paged-transactions.tsx`), 20 a page, also used by `/budget/spending`, `/transactions` and the wallet page.
- Select ticks rows for a split; the tab bar becomes the selection bar through `components/nav/tab-bar-takeover.ts`.

### Budget and bills (`app/(tabs)/budget.tsx`, `components/budget/`)

- `components/budget/use-budget.ts` reads the rows into `moneyLedger`, and `buildMoneyMonth` (`@repo/core`) turns a month into spending, even pace, bills still due, what is left (D1) and every sentence the screens show.
- The Month card is `CategoryRing` (`components/budget/category-ring.tsx`), laid out by `ringSegments`. Edit budgets (`app/budget/edit.tsx`) draws on the same ring. The monthly total is `preferences.monthly_budget`; without one the caps add up to it.
- By category and Top merchants come from `buildReport` (`packages/core/src/read-model/report.ts`), whose rows add up to the total. A merchant is one row whatever reference the bank puts in its code (`merchantGroups` in `read-model/merchants.ts`); every list or count of one merchant's payments asks `merchantGroups`, never the exact text.
- Ask Moni to suggest opens `/chat?suggest=…`; `lib/ai/chat/budget-ask.ts` asks the questions and `components/chat/budget-draft-card.tsx` sets the amount.
- Bills come from `selectUpcomingBills` (`@repo/core`). The bill page (`app/bill/[seriesKey].tsx`) and New bill (`app/bill/new.tsx`) write through `lib/supabase/recurring-overrides.ts`.
- Bill reminders: `syncBillReminders` (`lib/notifications/bill-reminder.ts`) makes the phone's scheduled notifications match the plan, rerun by `components/budget/bill-reminder-sync.tsx` in the tabs layout. Each bill keeps its soonest reminder still ahead, at 9:00 am the day before.
- Category caps are per currency. Setting a cap again revives its soft-deleted row, because the table is unique on user, category and currency.

### Debts and splits (`app/(tabs)/debts.tsx`, `app/debt/`)

- The Debts tab reads `summarizeDebts` (`@repo/core`) through `components/debts/use-debts.ts`: main-currency debts only.
- `app/debt/new.tsx` (Record a debt) and `app/debt/amount.tsx` (`mode=repay|more`) are the shared `AmountPage`. Remind hands a message to React Native `Share`.
- Debt activity creates linked cash transactions that never count as spending.
- The split page (`app/transaction/[id]/split.tsx`) runs `@repo/core`'s split draft (`startDraft`, `splitReducer`, `previewSplit`), shared with the web. It takes `?draft=` from Moni chat or `?bills=` from Activity's selection. Splits write through `lib/supabase/splits.ts` with Undo.

### Wallets (`app/wallets.tsx`, `app/wallet/`)

- `app/wallet/[id].tsx` is the wallet page; `?edit=balance` opens it with the balance sheet up (the check-in's Fix it). A balance fix there or on Edit wallet goes through `saveWalletBalance` (`lib/wallets/save-balance.ts`), which writes one correction row from `correctBalance` (`packages/core/src/write-plans/balance-correction.ts`); Undo restores `balance_confirmed_at`.
- `components/wallets/wallet-form.tsx` renders New wallet and Edit wallet. Alerts and Use as default save as they change; Save changes writes the name, type, colour and finish, and a correction when the balance was retyped.
- A wallet's icon is `WalletBadge` (`components/wallets/wallet-icon.tsx`): the linked app's launcher icon, else the type glyph. `keepAppIconOnline` (`lib/wallets/app-icon-upload.ts`) uploads a linked app's icon once for the web.

### Transaction detail (`app/transaction/[id]/index.tsx`)

- Edits go through `updateTransaction` with an Undo that writes the old values back. The pencil saves the payment's own name (`metadata.title`). Merchant opens `MerchantSheet` through `lib/merchants/pick-merchant.ts`: for a bank alert, Always saves a merchant name for every payment from that raw merchant (`nameEverywhere`); otherwise only this payment's `merchant` changes.
- **Add a receipt photo** uploads with `uploadReceiptImage` and reads it at once (`lib/receipts/read-receipt.ts`). **Receipt photo** opens through a signed link (`lib/receipts/photo.ts`).
- **Make it a bill** opens New bill filled from the payment (`billDueFrom`); the links card offers it when `paymentBill` (`@repo/core`) says the payment looks like a bill.

### Capture (`app/transaction/new.tsx`, `app/capture/`)

- Type it is the `AmountPage` with `PickerField`s. A typed expense that repeats a row or a waiting capture from the last 3 days opens the duplicate sheet (`lib/capture/type-duplicate.ts`).
- Scan a receipt (`lib/receipts/scan-receipt.ts`) launches the ML Kit document scanner through `modules/moni-document-scanner`. Android only, and it needs Google Play Services. `lib/receipts/normalize-scan.ts` caps the image at 1024 px.
- Say it uses `expo-speech-recognition` with the shared on-device options in `lib/speech/speech-recognition.ts`. They bias the recogniser to the user's wallets, currencies and usual shops, then money words, and a final result that names no money gives way to another hearing that does.
- Both go straight to `readCapture` (no queue), and Approve writes the transaction with source `camera` or `voice`. A read that is `unavailable` is held in the queue (`lib/capture/held-capture.ts`) and becomes a proposal once Moni can read it.
- The entry's place is `EntryPlace` (`lib/capture/entry-place.ts`). The place sheet (`components/capture/place-sheet.tsx`) searches own places, then Google through `lib/places/client.ts` (the backend's `/v1/places/*`, mock places without a backend), then `expo-location`'s geocoder. `lib/places/refresh-coords.ts` refreshes Google coordinates past 25 days and drops them past 30.
- Location for a capture reads a granted permission and never asks (`lib/location/location-snapshot.ts`).

### The capture pipeline (`lib/ai/`)

- An input goes to the MMKV queue (`lib/ai/processing-queue.ts`), then `processQueue` (`lib/ai/queue-processor.ts`) runs one item at a time through `lib/ai/run-extraction.ts` to the backend. A routine notification (`matchRoutine`, `packages/core/src/capture/routine.ts`: an auto-add rule or the user's own history) becomes a transaction marked as auto-added; anything else becomes a `proposed_transactions` row with its category prefilled.
- The AI client returns `{ status: 'ok' | 'skipped' | 'unavailable' }` and never throws. `getAiClient()` builds `@repo/ai`'s client, or the mock without a backend URL. AI comes with the account: never add a consent gate in front of an AI entry point ([docs/AI.md § Consent](../../docs/AI.md#consent)).
- Two captures of one payment count once: `lib/ai/duplicates.ts` matches them, and `lib/proposals/pairing.ts` is the only writer that folds one into the other.
- One run goes at a time, and a call during a run joins it. The notification listener's headless task, the app opening, the foreground, the network returning, Say it, Scan, chat and Retry all call `processQueue`. `lib/ai/queue-task.ts` registers a WorkManager task every 15 minutes or more as a safety net.
- Each run holds the `MoniQueueRun` headless task, because React Native pauses JS timers in the background without one. No foreground service: Play allows `dataSync` only for work the user starts (#194).
- A `created` result counts only once `waitForSync` sees Supabase accept the row. Anything else puts the item back with backoff. The rules are in [docs/AI.md](../../docs/AI.md#when-the-backend-is-unavailable).

### Review (`app/review.tsx`, `components/review/`)

- `lib/proposals/review-actions.ts` holds the decisions with no React: `approve`, `notMine`, `retypeEdits` and `undo`. Approve asks for a missing wallet before it writes, and adds the auto-add rule for Don't ask about similar unless the type was corrected.
- `lib/proposals/review-card-state.ts` is the card's state reducer, the swipe rule and `cardFit`.
- Approve and Not mine stamp the row and keep it; `pruneReviewHistoryDaily` (`lib/proposals/review-history.ts`) soft-deletes rows reviewed over 90 days ago (D6).
- `useReviewSession` keeps a decided card in `queue` until it has flown out; counts read `waiting`, which leaves it out.
- Each card's place is `shownPlace` from `useCapturePlaces` (`lib/proposals/capture-place.ts`): the pick on the card, else a `place_memories` match, else the phone's snapshot, which stays until the capture is deleted so Undo brings the map back. `components/review/capture-map.tsx` draws the card's header: the still map with its remove button, or No location with Add place. Where the sheet opens for a card with no place is `likelySpot` (`lib/capture/place-search.ts`).

### Android notifications and capture health

- The listener service lives in `modules/moni-android-apps` under the old react-native-android-notification-listener class names, because Android grants access to that exact component. When Android refuses to start the task, the service keeps the payload in a native inbox that `index.js` drains on the next run.
- The prefilter is on-device (`lib/notifications/notification-filter.core.js`). A one-time code is blanked at intake. Only linked apps are queued, and a redelivery with the same key and post time is not queued again.
- The app icon's badge is Android's own, drawn from shown notifications. `syncWaitingNotification` (`lib/notifications/review-notification.ts`) takes down answered captures' notifications and posts a low-importance count when the app is left with captures waiting. Posting needs `POST_NOTIFICATIONS`; some launchers also have their own per-app badge switch.
- Wallet-to-app linking uses any launchable app, through a MAIN and LAUNCHER `<queries>` intent (`plugins/with-notification-listener-manifest.js`), never `QUERY_ALL_PACKAGES`. A stale native build lists only the known finance apps rather than crashing.
- After extraction the processor posts the review notification (`lib/notifications/review-notification.ts`, payloads in `lib/notifications/review-notification.core.js`) with Not mine and Approve. An action runs `lib/proposals/review-actions.ts` in a headless task with the app closed. A routine auto-add updates one rolling Added automatically notification on a low-importance channel.
- Capture health (`lib/notifications/capture-health.ts`) records each app's last capture. `assessCadence` (`lib/notifications/capture-cadence.ts`) learns each app's rhythm, and `assessCaptureHealth` picks the one alert worth showing on Home and Capture sources.
- Battery and Autostart (`lib/notifications/battery.ts`) show the guide sheet, then open MoniCat's App info or the Autostart page. Moni never requests the battery exemption directly: Play limits it to use cases a budgeting app is not (#193).
- Background location for captures needs Allow all the time, asked through `askForBackgroundLocation` (`lib/location/background-location.ts`) after the Where you pay disclosure. Play limits that permission too; declare it before a Play release (`docs/launch/play-console.md`).

### Moni chat (`app/chat.tsx`, `components/chat/`, `lib/ai/chat/`)

- Chats live in MMKV (`lib/ai/chat/messages.ts`); Past days is `app/chat/history.tsx`. Each send names its chat, so a reply lands where it was asked, and a new chat sends no history (#283).
- Params: `draft` fills the composer in a new chat, `chat` opens a past chat, `focus=1` raises the keyboard, `bills` and `ask` attach bills as chips, `suggest` starts a budget suggestion.
- Draft cards (`components/chat/draft-card.tsx`) settle through the Review deck's `lib/proposals/review-actions.ts`. Answer cards are picked and filled on the phone (`pickAnswerCard`, `buildAnswerSnapshot` in `@repo/core`); the model's reply is only the caption.
- Agent turns go to `/v1/chat/step` with the tool context from `lib/ai/chat/agent-context.ts`. If the backend answers that route with a 404, the rest of the session asks `/v1/chat/analyze` with the snapshot from `buildChatSnapshot`.

### Evening summary (`app/summary.tsx`)

- Opening the summary counts the day (`recordSummaryOpened`, `lib/habit/habit.ts`). The chain also counts days the user logged or reviewed (`habitDays`, `habitChain` in `@repo/core`).
- `EveningSync` (`components/habit/evening-sync.tsx`) schedules 15 evenings ahead from `eveningNotifications` (`lib/notifications/evening-plan.ts`). A guess or a typed reply runs without opening Moni (`handleEveningResponse`).
- Home's `FreshStartCard` shows from 14 days past the rhythm.

### Onboarding

- After sign-up the guide runs on the real app. `lib/onboarding/guide-store.ts` reads the account's record once per sign-in, lays this phone's marks over it, and computes `guide$` with `guideAt` from `@repo/core`. An account made before onboarding never gets the guide.
- `lib/onboarding/guide-bar.ts` holds each step's words, button and glow per screen. `TabGuideBar` draws it over the tab roots, and `GuideGlow` rings the control it names.
- `lib/onboarding/alerts-step.ts` carries the alerts step on from wherever it stopped. The paywall seam is `lib/onboarding/paywall-stop.ts`, empty until the paywall is built (#165).
- `.maestro/flows/onboarding/onboarding.yaml` walks it with `run-flows.sh --seed onboard`.

### Sign in and account

- `app/(auth)/welcome.tsx` is the one way in. Continue with email opens `app/(auth)/email.tsx`, which asks `emailHasAccount` (`@repo/data`) and pushes `app/(auth)/password.tsx` or `app/(auth)/new-account.tsx`. `lib/auth/login-mode.ts` maps Supabase errors to each page's states. The email and password rules come from `@repo/core`'s `account-fields.ts`, shared with the web.
- The `handle_new_user` trigger creates the profile row on sign-up.
- Delete your account calls the `delete-account` Edge Function through `lib/auth/account-functions.ts`, which parses each answer with `@repo/types` schemas into ok, refused or unreachable.
- Scan to sign in (`app/sign-in/scan.tsx`) reads the web's `moni://sign-in?code=…` link, and `app/sign-in/index.tsx` approves it through the `qr-approve` Edge Function. `signInCode` (`lib/auth/sign-in-link.ts`) also reads the `monicat` schemes.
- Report a problem and Report this answer send through `openReport` (`lib/reports/open-report.ts`) with `gatherReportContext` (`lib/reports/context.ts`). Each field is checked against `reportCaptureContextSchema` and left out when its read fails, so gathering never blocks Send. `lib/reports/photos.ts` picks and shrinks the photos.

### Export and import

- Export writes one CSV through `buildMoniExport` (`packages/core/src/backup/`): a section per table, amounts in each row's own currency. `textCell` prefixes a value a spreadsheet would run as a formula, because merchant text comes from bank alerts. `lib/backup/share-file.ts` is the one file that uses `expo-sharing`.
- Import (`app/import/`) sorts a file into a MoniCat export (to Check the file) or any other CSV (to Match columns). It waits for `importReady`, because a store that has not pulled would take every row for new.
- Import is idempotent: a restore row's identity is its id and the store's copy always wins; a generic row's identity is its day, direction, amount, currency and merchant, counted so two identical coffees both land. `applyPlan` (`@repo/data`) writes parents first, so a run stopped anywhere finishes on the next run. `packages/data/src/__tests__/restore-sync.test.ts` covers it.

### Crash reports (`lib/observability/`)

- Only a build made with `EXPO_PUBLIC_SENTRY_DSN` has Sentry. `lib/observability/sentry.ts` is the only importer of the SDK, and every call is a no-op until `initSentry` finds the config. A Sentry failure never reaches the capture path.
- Each queued alert sends exactly one `capture.alert` span when it settles or gives up (`lib/observability/capture-span.ts`), with a fixed outcome name and never the AI's words.
- `lib/observability/scrub.ts` drops console breadcrumbs and `extra`, keeps a few contexts, strips URLs to their path, and turns every amount into `[n]` and every quoted string into `[text]` (`scrubErrorText` from `@repo/core`).
- Two accepted gaps: native Android crashes skip the JS scrub (Moni's native modules put no user text in errors), and a malformed generated Sentry options file stops the app starting; only `lib/observability/sentry-build.js` writes it.

## Tests and lints

```bash
pnpm --filter moni test            # node script tests, the notification suites, then Jest
pnpm --filter moni check-types     # route types, then tsc
pnpm --filter moni lint            # ESLint
pnpm --filter moni lint:copy       # glossary words and formats in UI copy
pnpm --filter moni lint:taste      # taste rules a parser can see
pnpm --filter moni lint:test-ids   # every control has a tid() testID
pnpm --filter moni lint:flow-ids   # every Maestro id: matches a rendered testID
pnpm --filter moni test:taps       # presses every control on every route (about 3 minutes)
pnpm --filter moni bench:chat      # offline chat grounding bench
```

- **Route mounts.** `__tests__/routes-mount.test.tsx` and its siblings mount every route through the real expo-router with real supabase-js and Legend-State against a fake backend (`__tests__/support/fake-backend.ts`): seeded, empty and offline, in light and dark, with each param missing, unknown and odd. A visit fails on a throw, a console error or warning, text outside `Text`, a NaN prop or `undefined` in copy. A new route fails until it has a row in `ROUTES` in `__tests__/support/route-harness.tsx`.
- **Skeletons.** `__tests__/skeletons.test.tsx` checks each screen opens with its skeleton's named blocks, in order and with the same heights.
- **Render parity.** `scripts/verify/render-parity.sh --base <ref>` (repo root) proves a change leaves what each route renders the same, without the phone. It sees each route's first screen only.
- **Typed routes.** `check-types` runs `scripts/gen-route-types.mjs` first, so a link to a missing route fails `tsc` without a dev server.
- **Ratchet lists.** `scripts/lint/copy-allow.txt`, `scripts/lint/taste-allow.txt` and `scripts/lint/test-id-exempt.txt` hold old hits that may stay. A check fails on a new hit, a stale entry, or a list longer than at `LINT_BASE_REF`. After fixing old code, regenerate the list with `--write` and commit it.
