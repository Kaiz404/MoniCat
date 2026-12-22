# MoniCat

A local-first, privacy-focused personal finance app for Android and the web. Track wallets, transactions, budgets and debts, and let AI turn natural language, receipt photos and (on Android) bank notifications into transactions. New kinds of spending are proposed for your review; routine bank notifications that match what you already categorized are added automatically and marked Auto.

The phone app (Expo) and the web app (Next.js) each sync directly to one Supabase project under row-level security, sharing their logic through workspace packages. A stateless Go gateway runs the AI on OpenRouter. The monorepo layout and the design are in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Get started

[CONTRIBUTING.md](CONTRIBUTING.md) covers set-up, running locally, testing and shipping. In short: `pnpm install`, `gh auth login`, `pnpm env:pull`, then `pnpm --filter web dev` on http://localhost:3000. A push to `main` that passes `scripts/verify/gate.sh` in CI deploys the database, the web and the phone app.

## Documentation

| Doc | Covers |
| --- | --- |
| [CONTRIBUTING.md](CONTRIBUTING.md) | Set up, run locally, test and ship (start here) |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | Monorepo layout, system design, data flows, hosting |
| [docs/SETUP.md](docs/SETUP.md) | Every env var, key and service, and the CI/CD secrets |
| [docs/DATABASE.md](docs/DATABASE.md) | Schema, RLS, sync columns, storage |
| [docs/AI.md](docs/AI.md) | AI pipeline, model, prompts, costs |
| [docs/WEB.md](docs/WEB.md) | The web app's design handoff |
| [docs/REDESIGN.md](docs/REDESIGN.md) | The phone app's v2 design handoff |
| [apps/mobile/README.md](apps/mobile/README.md) | The phone app's code |
| [apps/web/README.md](apps/web/README.md) | The web app's code |
| [apps/backend/README.md](apps/backend/README.md) | Backend endpoints, auth, Cloud Run deploy |
| [AGENTS.md](AGENTS.md) | Agent rules and skills |
