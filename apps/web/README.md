# MoniCat web app

A Next.js 16 App Router app with the same features as the phone app, plus desktop ones. The design handoff (boards, layouts, rules) is [docs/WEB.md](../../docs/WEB.md). This file maps the code.

## Develop

Set up with [CONTRIBUTING.md](../../CONTRIBUTING.md) (`pnpm env:pull` writes `apps/web/.env`; the names are in `.env.example`). Then:

```bash
pnpm --filter web dev        # http://localhost:3000, exactly: sign-in, Maps and the AI gateway allow only this origin
pnpm --filter web test       # Vitest
pnpm --filter web build
pnpm --filter web verify     # Playwright drive: every route, width and theme; last line PASS or FAIL
pnpm --filter web test:live  # the store against the dev project; skips without apps/mobile/.env.e2e
```

`verify` runs against a local Supabase stack it starts itself, or with `MONI_SUPABASE=hosted` against the dev project's keys in `apps/mobile/.env.e2e`. It needs Chromium once (`npx playwright install chromium`). The [web-verify skill](../../.claude/skills/web-verify/SKILL.md) drives it.

## Data

- `src/lib/moni-store.ts` mounts `@repo/data`'s `createMoniStore` on the browser client with `memoryPersist()`, one store per tab.
- `src/components/store/store-sync.tsx` (`StoreSync`, in the `(app)` layout) observes every table and pulls the ledger once a session exists. Sign-out goes through `signOut` in `src/components/shell/shell-store.ts`, the one sign-out path, which runs `signOutEverywhere`.
- `src/lib/ledger/use-ledger.tsx` is how screens read: `LedgerProvider` (in the shell) builds the tables, `projectFinance`, the money month, the waiting captures and a calendar (`createCalendar` on the profile's finance timezone, else the browser's) and re-reads only the rows a store change touched (`table-view.ts`); a new minute redoes only what depends on the clock. Its clock starts after hydration, so the server's HTML always matches.
- `src/lib/ledger/commit.ts` is how screens write: `commit` applies a `@repo/core` write plan with `applyWrites`, then shows a toast whose Undo (and Ctrl Z) applies `undoWrites`, or runs the plan's own undo through `applyPlan`. Splits write through `src/lib/ledger/splits.ts`.
- `src/lib/ai.ts` (`webAiClient`) is `@repo/ai`'s client on the browser session.
- `src/lib/supabase/client.ts` (browser) and `src/lib/supabase/server.ts` (Server Components and the auth callback), typed with `@repo/types/database`.

## Structure

| Path | Owns |
| --- | --- |
| `src/proxy.ts`, `src/lib/routes.ts` | Cookie session refresh on every request; signed-out visitors on private paths go to `/login?next=…`, signed-in visitors on the sign-in pages go to the app. `MONI_MAINTENANCE_UNTIL` rewrites every page to `/maintenance` |
| `src/app/layout.tsx` | `@repo/design/tokens.css`, Funnel Display from `public/fonts/` (the Windows and Linux build the boards render with), and the theme and layout scripts that run before paint |
| `src/app/(app)/layout.tsx` | Reads the profile on the server (name, main currency, finance timezone, onboarding) and renders `Shell` |
| `src/app/auth/callback/route.ts` | The PKCE code exchange for Google sign-in and email links; the only route handler |
| `src/app/(marketing)/`, `src/components/marketing/`, `src/components/legal/` | The landing page and the legal pages, rendered from `docs/legal/` through `scripts/markdown-loader.cjs` |
| `src/lib/site-facts.ts` | Every fact the site states; an unconfirmed one shows as "[CONFIRM: …]" through `<Fact>` |
| `src/components/auth/` | Sign in, create account, forgot, verify, reset; the QR panel on `src/lib/qr-sign-in.ts` |
| `src/app/delete-account/`, `src/components/account/` | Delete your account (public page and Settings dialog) through `src/lib/account-functions.ts`, and Export data |
| `src/components/shell/` | `Shell`, the sidebar, rail and tab bar (`nav-bars.tsx`), the Ctrl K palette, panes and overlays (`later.tsx` loads the ones that open on demand after the page), `shell-store.ts` (drafts, overlays, toasts, the tab's chats) |
| `src/components/home/` | Home: the rings hero, the field (`home-field.tsx`), Spent by category, the wallet strip, the review card, the side cards, Customise (`src/lib/home-layout.ts`), and Today's summary (`today-screen.tsx`) |
| `src/components/activity/` | Activity: one `ActivityScreen` under `src/app/(app)/activity/layout.tsx`, so `/activity/<id>` opens the pane without remounting the list; filters and paging in `src/lib/activity-query.ts`; Make it a bill (`bill-form.tsx`) |
| `src/components/budget/`, `src/components/debts/` | Budget and Debts, with view logic in `src/lib/budget-view.ts` and `src/lib/debts-view.ts` |
| `src/components/ledger/` | What the ledger screens share: `SidePanel`, `ResizeHandle`, rows, glyphs, the URL state (`use-query-param.ts`, `useStepBack`) |
| `src/components/review/` | Home's Review drawer (`review-drawer.tsx`), one capture (`capture-pane.tsx`), All caught up and Recently reviewed; URL state in `src/lib/review-view.ts` |
| `src/components/places/` | Where you spend: pins over a Google map that takes no gestures (`map-ground.tsx`), the side card, Day by day, Without a place; maths in `src/lib/places-view.ts` |
| `src/components/wallets/` | All wallets, a wallet's page, the wallet forms, the check-in, finishes (`wallet-finish.tsx`) and badges (`wallet-badge.tsx`) |
| `src/components/chat/` | Moni chat: the pane, threads (`thread.ts`), `ask.ts` (category drafts with no AI call, questions through the gateway, the agent through `src/lib/chat-agent.ts`), answer, draft and split cards |
| `src/components/split/` | Split it yourself, in the side panel |
| `src/components/receipt/` | The receipt row, the full-screen viewer and Upload the receipt |
| `src/components/settings/` | Settings' frame (nav from `src/lib/settings-nav.ts`), Profile, Categories, Merchant names, Import and export (`src/lib/import-flow.ts`) |
| `src/components/categories/` | `NewCategoryDialog`, the New category row every category pick ends with |
| `src/components/appearance/`, `src/lib/appearance.ts` | The Appearance panel; the field theme and background, kept per browser and applied before first paint |
| `src/components/onboarding/`, `src/lib/onboarding/` | The guide bar (`GuideHost`), its start and keys |
| `src/components/states/` | Full-page states, the offline banner and leave warning (`connection.tsx`), Sign in again, first-load blocks (`skeleton.tsx`), `Grow` slots |
| `src/components/controls/` | `Floating`, `Select`, `DateField`, `RangePicker`, `MonthField`, `AmountInput`, on ui-sdk (behaviour only; read the ui-sdk note in `AGENTS.md` first) |
| `src/components/report/` | The report dialog, sent with `src/lib/report-context.ts` |
| `src/lib/sentry.ts`, `src/lib/sentry-client.ts`, `src/instrumentation.ts`, `src/instrumentation-client.ts` | Sentry, off unless `NEXT_PUBLIC_SENTRY_DSN` is set at build time. `sentryOptions` holds the privacy line; error text is scrubbed with `scrubErrorText` |
| `src/lib/glyphs.generated.ts` | MDI paths for icons rows name as data, from `scripts/gen-glyphs.mjs` |
| `scripts/verify/` | The Playwright drive (`drive.mjs`) and one file per area; `skeletons.mjs` fails a first-load block that moves or resizes once loaded |

## The shell

- **One tree for every layout.** `src/lib/layout.ts` holds the breakpoints (phone under 700 wide or 500 tall, rail with one column to 1024, rail to 1360, sidebar beyond). It generates the media queries that show the sidebar, rail or tab bar (`data-only="…"`) and the script that sets `<html data-layout>`. Nothing remounts when the layout changes, so a half-typed field survives.
- **Where you are lives in the URL**: the route, `?pane=chat|add` for Moni chat and Add, `?review=` for Home's Review drawer. Drafts, the open overlay and toasts live in `shell-store.ts`.
- **One list of places** (`src/lib/nav.ts`) feeds the sidebar, rail, tab bar, Ctrl K palette (`src/lib/commands.ts`), the G-then-letter keys and the shortcuts dialog (`src/lib/keys.ts`). Keys: Ctrl K, /, N, ?, Esc, Ctrl Z, G then H A B D W M R S. They rest while you type, except Ctrl K and Esc. Screen keys go through `useScreenKeys` (`src/lib/screen-keys.ts`).
- **The side panel** is one component, `SidePanel` (`src/components/ledger/side-panel.tsx`), in the shell's right slot (`panelBesidePage` in `src/lib/layout.ts`). Widths are kept per browser in `src/lib/sizes.ts`.
- **Motion** uses the shared spring curves (`--ease-*`, `--duration-*` from `tokens.css`). Under `prefers-reduced-motion`, panes and dialogs fade.
- **Brand**: `src/components/brand.tsx` inlines `@repo/brand`'s SVG and wordmark strings. Icons are `@mdi/js` paths by the phone's kebab names (`src/lib/icons.ts`).
