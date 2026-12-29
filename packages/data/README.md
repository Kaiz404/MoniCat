# @repo/data

The synced ledger both apps hold ([ADR 0003](../../docs/adr/0003-web-shares-the-legend-state-store.md)): Legend-State observables over Supabase, built by one factory with the platform's client and persistence handed in. Raw TypeScript, no build step.

## Modules

| Module | Owns |
| --- | --- |
| `src/store.ts` | `createMoniStore({ supabase, persist, uuid, platform })`: one observable per synced table plus `profilePreferences$`, sync start and stop (`startSync`, `signOutEverywhere`, `clearStore`), pull state (`whenPulled`, `firstPull`, `unanswered$`, `refusedPulls$`), write state (`writes$`, `onWriteRefused`), `wake`, `retryNow`, and onboarding marks (`recordOnboardingStep`) |
| `src/row-sync.ts` | `createRowSync`: sends one row's writes one at a time, in order, and judges whether a realtime version is newer (`isNewer`) |
| `src/gateway.ts` | `createRowGateway`: `createOrRevive`, `update`, paged `list`, and `changesSince` (the `sync_changes` call) |
| `src/supabase.ts` | `MoniSupabase`, and the rules for whether a failure retries (`gotNoAnswer`, `wasRefused`) |
| `src/timing.ts` | `deadline` and `sleep`: request timeouts that work where fetch never gives up |
| `src/apply.ts` | `applyWrites`: carries a `@repo/core` write plan out in one Legend batch, all or nothing |
| `src/backup.ts` | Import and export on the store: `readStoreSnapshot`, `storeHasPulled`, `applyPlan` (writes an import plan in chunks, parents first) |
| `src/debt-repair.ts` | `repairDebtMirrors`: makes the cash row of a debt entry that an interrupted offline write never made |
| `src/persist.ts` | `MoniPersist`, and `memoryPersist()` for the web and tests |
| `src/profile.ts` | Profile preferences (`updateProfilePreferences`) and onboarding steps (`recordOnboardingStep`; `record_onboarding_step` in `docs/DATABASE.md`) |
| `src/accounts.ts` | `emailHasAccount`: whether an address has an account, for the one sign-in door |
| `src/receipts.ts`, `src/signed-links.ts` | `receiptPhotos`: signed links to private receipt photos, cached until five minutes before they expire |
| `src/app-icons.ts` | `appIcons` and `appIconUploads`: the banking app icons the phone uploads to the `app-icons` bucket |
| `src/reports.ts` | `sendReport`: Report this answer and Report a problem, with its photos |

## How the store syncs

- A table syncs only while `authReady$` is true and something observes it. Each app observes every table and calls `startSync` once a user is signed in. `startSync` clears the store first when the device holds another account's rows (a session that ended without Sign out), before anything is shown or sent.
- Every table is asked for at once, what the first screen draws first, since a phone sends 5 requests at a time and a browser on HTTP/1.1 sends 6. Legend-State's `sync()` resolves before its pull lands, so `pullAll` awaiting each one holds nothing back; `whenPulled` is the wait for rows.
- A pull reads a table in id order. The first page brings the exact count and shows how many rows the server gives at once (its `max_rows`); the rest go out six at a time, or one at a time after a first page slower than 5 s, when pages sharing the connection could each run past their timeout. Each page starts on the row the page before it ended on: a page without that row means rows were deleted between the two reads, so the pull goes on past the last row it holds, a page at a time, until nothing new comes. It does the same when no count came or the last page is full. A row added meanwhile comes through the change feed.
- A pull asks for what changed since the newest server stamp an earlier pull of that table brought, less five minutes, deleted rows included. It never goes by the device's clock, nor by a row the feed brought or this device wrote, which can be newer than one that never arrived. With no stamp yet, and when an app opens (`startSync({ fullReset: true })`) with no full pull of every table landed for the account in the last 24 hours, it asks for every live row and leaves the table holding what the server holds, without emptying it first, so a row whose write is pending, or landed while the pull ran, is never dropped. A full pull cut short runs again at the next open. Retry asks for every row too. Any other open, and a headless start, ask only for what changed. Rows the device already holds unchanged are not merged again. A pulled row older than this device's write to it that landed while the pull ran is dropped, since the pull read it before that write.
- Each row's writes go out one at a time, in the order they were made, so an Undo a second after a change always lands last. A write that points at a new row waits until that row's insert lands or is refused for good.
- A write that never reached Supabase, or failed for a passing reason (a 5xx, 408, 425 or 429, a page a proxy answered, an expired session, a row not inserted yet), retries from 1 s, doubling to 5 minutes, and at once when the row it points at lands. A 401 refreshes the session first. A write Supabase refused (a 4xx carrying PostgREST's or Postgres's code: row-level security, a check, a missing table) does not retry on its own; Retry or the next start sends it again, it stays counted in `writes$.refused` until a write to that row lands, and `onWriteRefused` fires.
- A write with no answer in 30 s, or a pull page with none in 60 s, counts as lost and goes again (`deadline` in `src/timing.ts`), because React Native's fetch on Android never gives up. A failed pull shows its error at once.
- `wake` (the network or the app coming back) drops every request still out, sends each waiting write now, and resends a catch-up that got no answer. `retryNow` (the user's Retry) does that, sends the refused writes too and pulls again; it resolves once each has had its answer, true when nothing is left to sync, so the apps can say how it went.
- Realtime echoes are judged by the server's `updated_at`. Realtime never replays what it missed while its socket was down, so each time a feed joins again the store asks `sync_changes` once for every table's rows changed since 5 minutes before the newest server stamp seen. A table that answers `CHANGES_CAP` rows is pulled in full instead.
- `firstPull(table)` reads `landed`, `refused`, `out`, or `unanswered` when a pull of that table landed on this device before. With no earlier pull, `out` turns to `lost` after 10 s, which screens show as Couldn't load with Try again. It is the input of core's `loadStateOf`.
- The store marks onboarding's `signed_up` for an account under a day old, and `wallet_made` and `first_entry` when a wallet or transaction first reaches the server. While no main currency is stored and a wallet exists, it adopts the oldest wallet's currency (`firstWalletCurrency`).
- `signOutEverywhere` turns sync off, runs the platform's clean-up, clears every table and its sync metadata, then signs out of Supabase.

## Adapters

| | Phone | Web |
| --- | --- | --- |
| `supabase` | `createClient<Database>` with MMKV session storage (`apps/mobile/lib/supabase/client.ts`) | `createBrowserClient<Database>` from `@supabase/ssr` (`apps/web/src/lib/supabase/client.ts`) |
| `persist` | `LogPersistPlugin` (a blob per table and a log of the rows saved since) over the `legend-store` MMKV (`apps/mobile/lib/mmkv/`) | `memoryPersist()` (`apps/web/src/lib/moni-store.ts`) |
| `uuid` | `expo-crypto`'s `randomUUID` | `crypto.randomUUID` |

The shared lint bans `@legendapp/*`. This package's `eslint.config.js` allows Legend's platform-free entry points, because the store is this package's subject, and keeps Legend's React bindings and platform persistence plugins banned. The package imports no React; React is a peer dependency, so each app's Legend React bindings and this store resolve the one React that app pins.

## Scripts

```bash
pnpm --filter @repo/data test         # Vitest, against memoryPersist() and a stand-in for PostgREST with latency, server times and a change feed
pnpm --filter @repo/data check-types
pnpm --filter @repo/data lint
# A first sign-in's pull against the dev project as the e2e user, Android-like: 300 ms more per request, 5 out at once
EXTRA_RTT_MS=300 MAX_PER_HOST=5 pnpm --filter @repo/core exec tsx ../data/scripts/time-first-pull.ts
```
