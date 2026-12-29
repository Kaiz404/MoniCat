# MoniCat architecture

MoniCat is a local-first personal finance app. It has four parts: an Expo phone app, a Next.js web app with the same features plus desktop ones, a stateless Go AI gateway, and one Supabase project (Postgres, Auth, Storage, Realtime, Edge Functions). Shared logic lives in workspace packages under `packages/`.

## System diagram

```mermaid
flowchart LR
  subgraph mobile [Expo phone app]
    chat[Chat / Receipts / Notifications]
    legend[Legend-State store, MMKV]
  end
  subgraph web [Next.js web app]
    webstore[Legend-State store, memory]
  end
  subgraph gobackend [apps/backend Go + Gin]
    authmw[JWKS ES256 auth]
    router[Model routing]
  end
  llm[OpenRouter API]
  supa[(Supabase: Postgres + Auth + Storage)]

  chat -->|"Bearer user JWT"| authmw --> router --> llm
  web -->|"Bearer user JWT"| authmw
  legend <-->|"publishable key + user JWT"| supa
  webstore <-->|"publishable key + cookie session"| supa
  authmw -.->|"JWKS fetch"| supa
```

## Monorepo layout

```
apps/mobile/                 Expo SDK 58 + expo-router: the phone app (apps/mobile/README.md)
apps/backend/                Go + Gin AI gateway to OpenRouter (apps/backend/README.md)
apps/web/                    Next.js 16 web app: desktop and phone layouts in one app (apps/web/README.md, docs/WEB.md)
packages/types/              @repo/types: Zod schemas, inferred types, generated database types, the AI wire contract
packages/core/               @repo/core: pure domain rules both apps share (packages/core/README.md)
packages/data/               @repo/data: the synced Legend-State store and Supabase row gateway (packages/data/README.md)
packages/ai/                 @repo/ai: the Go AI gateway client (packages/ai/README.md)
packages/design/             @repo/design: design tokens; generates the phone's global.css and the web's tokens.css
packages/brand/              @repo/brand: the Cat Pebble mascot, wordmark and lockups as SVG and HTML strings
packages/typescript-config/  tsconfigs; shared.json has no DOM library
packages/eslint-config/      ESLint configs; shared bans platform imports
evals/                       AI eval datasets and runner, run as Langfuse experiments (evals/README.md)
marketing/promo/             Remotion promo videos; the videos live in Google Drive (marketing/promo/README.md)
supabase/                    Migrations, Edge Functions, config.toml, storage policies (supabase/README.md)
docs/                        This documentation set
```

Turborepo runs every workspace, Go included: `apps/backend/package.json` calls `go run`, `go build`, `go vet` and `go test`. Commands to run each app are in [CONTRIBUTING.md](../CONTRIBUTING.md).

## Core decisions

- **Both apps hold the same synced store.** `@repo/data`'s `createMoniStore` builds Legend-State observables that sync straight to Postgres through Legend-State's CRUD sync and Supabase realtime. Each app hands in its Supabase client and its persistence: MMKV on the phone, memory on the web ([ADR 0003](adr/0003-web-shares-the-legend-state-store.md)). Writes land in the local store first and sync in the background, gated on the Supabase session. Synced tables soft-delete (`deleted` column) and pull incrementally by the server's `updated_at`. A create that clashes with a soft-deleted row revives it, so a restore from a MoniCat export is idempotent. Each row's writes reach Supabase one at a time, in order, and a write Supabase refused stays counted as unsent until a later write to that row lands. How the store pages, retries, times out and catches up after realtime drops is in [packages/data/README.md](../packages/data/README.md).
- **Finance reads are projected, not refetched per screen.** `@repo/core`'s read model maps synced rows into one normalized projection (`projectFinance`) and answers what cards, charts, lists, budgets, debts and AI snapshots show. On the phone, `apps/mobile/lib/finance/projection.ts` keeps it current row by row and wraps it in cached Legend `computed` selectors; on the web, `useLedger` (`apps/web/src/lib/ledger/use-ledger.tsx`) keeps each table as a cached view and redoes only the parts whose tables changed. Budget, Home, Review and the chat snapshot read one money month (`buildMoneyMonth`), so spend, even pace, bills and debts due and what is left agree everywhere.
- **Commands are plans.** A ledger command in `@repo/core` (`packages/core/src/write-plans/`) returns the rows to insert, patch and soft-delete, and writes nothing. Each app commits the plan to its store (`applyWrites` in `@repo/data`), and an Undo applies `undoWrites`.
- **Money is integer minor units in application contracts.** `@repo/types` exposes branded `MinorAmount` fields (`amountMinor`, `initialBalanceMinor`). Decimal conversion happens only at the database, form and AI boundaries. Aggregates and charts keep their ISO currency key and never combine currencies.
- **Mobile and web never talk to each other.** Both are Supabase clients under RLS that honour soft deletes. The web has no API routes for app data. Anything both apps need lives in Supabase (data, and Edge Functions for secret-key operations), the Go backend (AI), or a workspace package (source TypeScript that Metro and Next read with no build step). Logic is written once and views once per platform ([ADR 0001](adr/0001-share-logic-write-views-twice.md)).
- **One Next.js app draws both web layouts** ([ADR 0002](adr/0002-one-nextjs-app-for-both-web-layouts.md)). Ledger data loads into the browser; only the landing page, auth and the shell render on the server.
- **The Go backend is stateless.** It verifies the caller's Supabase JWT against the project JWKS (ES256), calls OpenRouter and returns extraction results. It traces each AI request to Langfuse ([AI.md › Tracing](AI.md#tracing)). It never touches the database: the phone inserts `proposed_transactions` rows itself.
- **The Go backend also proxies Google Places (New)** shop search, so the Places key never ships in an app. It returns place IDs and coordinates and stores nothing.
- **One AI client for both apps.** `@repo/ai`'s `createAiClient` takes the gateway URL, a token getter and an image encoder, and never throws. The web calls the gateway from the browser, which allows only the origins in `CORS_ALLOWED_ORIGINS`.
- **Shared types via `@repo/types`.** Zod schemas are the single source of truth and TypeScript types are inferred. The AI wire contract is Zod schemas there too. The Go structs mirror it, and the golden fixtures in `packages/types/fixtures/ai/` that both sides decode keep them in step ([AI.md](AI.md)).
- **AI writes to the ledger only for routine notifications and for alerts that name a transfer without doubt.** An extraction becomes a `proposed_transactions` row that the user approves or marks Not mine. The exception is a bank notification that matches the user's own recent, consistently categorized history: it is added directly with `metadata.ai_suggested = true`. A notification that completes an own-wallet transfer pair (`apps/mobile/lib/ai/duplicates.ts`) joins its other half as one transfer. Manual inputs (text, voice, receipts) always go to review. Learning is the transaction history itself; there is no separate model or table.
- **Crash and capture health reports go to Sentry (EU).** The phone reports only in a build with `EXPO_PUBLIC_SENTRY_DSN`. The native SDK starts in `Application.onCreate` and the JS SDK at the top of `apps/mobile/index.js`, so the headless capture task is covered. Tracing is off except one span per alert that enters the capture queue, carrying its outcome, timings, bank app package and where it ran. The web reports only with `NEXT_PUBLIC_SENTRY_DSN` ([SETUP.md › Sentry](SETUP.md#sentry-web-errors)). Nothing leaves either app with amounts, merchant or wallet names, alert or chat text, or location. The onboarding funnel is read from MoniCat's own Supabase rows, with no analytics SDK.

## AI data flow

```
Chat text / receipt photo / Android notification
        │
        ▼
MMKV processing queue (lib/ai/processing-queue.ts)
        │
        ▼
queue-processor.ts (inline: listener task, app, periodic task)
        │
        ▼
run-extraction.ts → AiClient (@repo/ai) ──HTTP──► Go backend ──► OpenRouter
        │
        ▼
proposed_transactions (unreviewed)
        │
        ▼
Review deck (app/review.tsx) → Approve → real transaction / Not mine → rejected
   or the Android review notification (Not mine and Approve), handled headless
```

A new notification capture also posts a Moni notification with the same actions. An action tap runs in a headless task (expo-task-manager, registered in `apps/mobile/index.js`) even with the app killed. It turns store sync on for the signed-in session, runs the same `apps/mobile/lib/proposals/review-actions.ts` the deck uses, and waits for Supabase before the task ends. That file is the phone's adapter over `@repo/core`'s `planReview`, which the web's Review drawer also decides through; the phone's adapter adds the capture log, the receipt upload queue and where the phone was. Only a routine alert reaches the ledger without Approve. Once Supabase has it, the processor posts or replaces one Added automatically notification for the day, whose Undo removes that latest row.

The phone prefilters Android notifications on the device (`apps/mobile/lib/notifications/notification-filter.core.js` requires a money amount signal and a transfer signal) before anything reaches the queue, so the backend sees only plausible candidates.

## Auth

- Users sign in with Supabase Auth: email and password, Google, or (on the web) by QR from the phone. Sessions persist in MMKV on the phone and in cookies on the web. On the phone the access token refreshes on a timer only while the app is in the front (`ForegroundTokenRefresh`); the headless runtime refreshes an expired one on demand through `getSession()`.
- Supabase signs access tokens with an asymmetric ES256 key. The Go backend verifies them statelessly through the JWKS endpoint.
- Keys are Supabase's new system: `sb_publishable_...` in clients, `sb_secret_...` server-side only. Never use the legacy `anon` or `service_role` keys.
- Work that needs the secret key runs as Supabase Edge Functions (`supabase/functions/`), which both apps call:
  - `delete-account` (the user's access token): deletes everything under `receipts/{uid}/`, `app-icons/{uid}/` and `report-images/{uid}/`, then the auth user, which every table cascades from, then asks Langfuse to delete the user's AI traces (best effort, 10 s at most, never fails the call). A retry after a partial run converges. Returns `{ ok: true }`, or `{ error }` with 401 or 500. The app then runs its usual sign-out.
  - `langfuse-sweep` (a shared secret, not a user): `pg_cron` calls it daily to delete production AI traces older than 25 days from Langfuse (`docs/launch/retention.md`). Returns `{ requested }`, or `{ requested, error }` with a 502 when Langfuse stopped it short. Each run checks in to the Sentry cron monitor `langfuse-sweep` (project `moni-jobs`), which emails the owner when a run fails or is missed.
  - QR sign-in, so a browser signs in from the phone. The web calls `qr-start` with no session and gets `{ requestId, pollSecret, code, codeExpiresAt, expiresAt }`. It shows `moni://sign-in?code=<code>` as a QR (the e2e build's scheme is `moni-e2e`) and polls `qr-poll` with `{ pollSecret }` every few seconds. The answer is `{ status: 'waiting', code, codeExpiresAt }` (the code rotates every 60 s; show the newest), `{ status: 'approved', tokenHash }` exactly once, or `{ status: 'expired' }` (the request lives 10 minutes; start a new one). The phone scans, calls `qr-approve` with its access token and `{ code, step: 'check' }` to get `{ browser }` ("Chrome on Windows"), which also holds that code for 2 minutes so it can't rotate while the user decides, asks the user, then sends `step: 'approve'` and gets `{ ok: true }`. A lapsed code answers 410 and a used one 409. The web finishes with `supabase.auth.verifyOtp({ token_hash: tokenHash, type: 'magiclink' })`. `qr-start` allows 10 live requests per address (429 beyond).

## Theming

- `@repo/design` (`packages/design`) holds the tokens and generates `apps/mobile/global.css` and the web's `tokens.css`. Screens use semantic utilities (`bg-canvas`, `bg-card`, `text-foreground`) and category and state tokens, never raw hex. The phone styles with Tailwind through Uniwind (`className`); the web reads the same CSS variables.
- [DESIGN_SYSTEM.md](DESIGN_SYSTEM.md) holds the phone's v1 visual rules and [REDESIGN.md](REDESIGN.md) the v2 design.
- On the phone, the appearance preference (`system` until the user picks, or `light` or `dark`) is stored in MMKV (`apps/mobile/lib/mmkv/preferences.ts`) and applied with `Uniwind.setTheme` (`apps/mobile/lib/theme/preference.ts`). JS-only colour consumers (tab bar, charts, map pins) use `useThemeTokens()`.

## Hosting and scale

MoniCat targets about 1,000 users at minimal cost, run by one developer:

- Supabase free tier (Postgres, Auth, Storage, Realtime), project `yucjcjquwpwkgowzthhn` in `ap-southeast-1` (Singapore).
- OpenRouter pay-per-token credit, one model for every flow (`llm.Model` in `apps/backend/internal/llm/models.go`; cost estimate in [AI.md](AI.md)).
- The Go backend on Cloud Run in `asia-southeast3` (Bangkok), scaling to zero.
- Phone JS updates over the air through EAS Update on the Free plan, on channels `production` (Play), `preview` (the daily app) and `e2e`. Native changes go through Play ([SETUP.md › Over-the-air updates](SETUP.md#over-the-air-updates)).
- The web on Vercel (project `moni-web`, functions in `sin1`, Singapore) at https://monicat.app. It holds only the publishable key. The owner chose the Pro plan, because the Hobby plan rules out commercial use.
- A green gate on `main` deploys all of it from GitHub Actions ([CONTRIBUTING.md › Ship](../CONTRIBUTING.md#ship)).
