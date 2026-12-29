# Contributing to MoniCat

The playbook for anyone working on this repository, person or agent. Read it before your first change.

## TL;DR

1. `pnpm install`, `gh auth login`, `pnpm env:pull`, then `pnpm --filter web dev` on http://localhost:3000.
2. Sign up in the app with your own account. Row-level security shows each account only its own data.
3. Make the change. Run `scripts/verify/gate.sh` until it prints `gate passed`.
4. Commit with a Conventional Commits subject and push straight to `main`. There are no PRs or approvals.
5. CI runs the same gate. When it passes, CI deploys the database, the web app and the phone app to production. A push that fails the gate deploys nothing.

A push to `main` is a release to real testers within minutes. Push only what you would ship.

## Set up

You need Node 22, pnpm 9 (`corepack enable`), Go 1.26 (the gate builds and tests the backend) and the GitHub CLI; Docker too, for the browser checks. You need write access to `Kaiz404/MoniCat`; ask the owner.

```bash
pnpm install
gh auth login
pnpm env:pull
```

`pnpm env:pull` writes `apps/web/.env` and `apps/mobile/.env` from the repository's GitHub Actions variables. Every value in them ships to browsers and phones anyway: the Supabase URL and publishable key, the AI backend URL, the browser Maps key, the Google web client ID. It keeps a file that exists; `--force` replaces it. You never need a secret to work on the web.

## Run it locally

### Web

```bash
pnpm --filter web dev    # http://localhost:3000
```

Use port 3000 exactly. Google sign-in, the Maps key and the AI backend allow only that local origin, so on another port sign-in and Moni chat fail.

The local web talks to the shared dev Supabase project and the deployed AI backend on Cloud Run. Your data is your own account's; never write to another user's rows or run destructive SQL against the project. It also holds closed testers' data.

### Mobile

The phone app needs a native dev client, not Expo Go. On Windows, build from WSL. `pnpm env:pull` gives enough for a dev build; the Maps key and other build-only values stay with the owner. Steps: [apps/mobile/README.md](apps/mobile/README.md).

### Backend

You rarely need it: the web and the phone use the deployed backend. To run it, you need your own `apps/backend/.env` with an OpenRouter key ([apps/backend/README.md](apps/backend/README.md)).

## Test

| Check                                                                                                            | Command                                                                              | Needs                                                                                                                                                                                                                              |
| ---------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The gate: types, lint, unit and Go tests, mobile lints, dead code, doc references and status logs, the web build | `scripts/verify/gate.sh`                                                             | Nothing beyond setup. This is the bar CI holds every push to.                                                                                                                                                                      |
| One package's tests                                                                                              | `pnpm --filter web test`, `pnpm --filter moni test`, `pnpm --filter @repo/data test` | Nothing                                                                                                                                                                                                                            |
| The web in a real browser, every route and both themes                                                           | `pnpm --filter web verify`                                                           | Docker and the Supabase CLI. It runs against a local Supabase stack it starts itself, with no secrets ([supabase/README.md › Local stack](supabase/README.md#local-stack), [web-verify skill](.claude/skills/web-verify/SKILL.md)) |
| By hand                                                                                                          | `pnpm --filter web dev`                                                              | Your own account                                                                                                                                                                                                                   |

### Lint baselines

`apps/web/eslint-suppressions.json` and `apps/mobile/eslint-suppressions.json` hold the lint errors that predate a rule, so the rule fails every new violation without blocking on old ones. Never add to them. When a change fixes a suppressed violation, lint fails until you shrink the file: run `pnpm exec eslint --prune-suppressions <the lint script's paths>` in that app and commit the result.

### Dead code

knip runs twice in the gate. The first pass fails on an unused file, export or dependency. The second, `knip --production`, fails on a module that only tests reach: put a test-only helper under `__tests__/`, and land a new module together with its first production caller.

Agents follow [moni-verify](.claude/skills/moni-verify/SKILL.md) for the full verification contract and [moni-taste](.claude/skills/moni-taste/SKILL.md) before any change a user sees.

## Ship

Push to `main`:

```bash
scripts/verify/gate.sh
git add <your paths>          # not -A when someone else's work shares the checkout
git commit -m "feat(web): ..."
git push origin main
```

`.github/workflows/ci.yml` then runs the gate. After it passes, Supabase and the backend deploy side by side; web and mobile wait for Supabase only:

1. **Gate.** The same `scripts/verify/gate.sh`. If it fails, nothing below runs.
2. **Deploy Supabase.** Applies new migrations in `supabase/migrations/` and redeploys the Edge Functions. Web and mobile wait for it, so they never ship ahead of their schema.
3. **Deploy backend.** When `apps/backend` differs from the commit the live image was built from, builds it and deploys it to the Cloud Run service `moni-ai-backend` ([apps/backend/README.md](apps/backend/README.md#deploy-google-cloud-run)). The clients do not wait for it, so a backend change must keep working with the web and phone builds already out.
4. **Deploy web.** A production deploy of the Vercel project `moni-web`, live on https://monicat.app.
5. **Deploy mobile.** An over-the-air update to the Play build and the owner's daily app, which testers get on their second launch. When the change touches native code (a new native module, a config plugin, a native setting in `app.json`), CI instead builds, signs and releases a new version to Play's internal track, which takes about 25 minutes. Its last step puts the newest Play build's APK on the GitHub Release that https://monicat.app links to ([docs/SETUP.md](docs/SETUP.md#apk-download)).

Watch it with `gh run list -L 3` or in the repository's Actions tab. If two pushes land close together, the later run ships both. To retry a failed deploy, rerun the newest run on `main`: an older run checks out its own commit and would ship older code.

The same workflow also has an **Android debug build** job (Expo prebuild and Gradle `assembleDebug`, 17 to 28 minutes) that runs only on a manual run (**Actions › CI › Run workflow**) or an `android/v*` tag pushed by hand, and uploads `app-debug.apk` for seven days. The `Supabase usage` workflow checks the project's daily request count every morning ([supabase/README.md](supabase/README.md#usage)).

### When a push breaks something

- **The gate fails in CI.** Nothing deployed. Fix it and push again; `gh run view <id> --log-failed` shows why.
- **Something broke in production.** `git revert <sha>` and push. The revert goes through the same pipeline and redeploys every surface.
- **A bad migration.** Migrations only go forward: write a new migration that repairs it and push. Never edit a migration that has already shipped.

## Rules

- A migration ships to the project that holds testers' data. It must keep existing rows and be safe to run on them.
- Never commit an `.env` file or a key. Public config lives in GitHub Actions variables, secrets in GitHub Actions secrets ([docs/SETUP.md › CI/CD](docs/SETUP.md#cicd)); only the owner changes them.
- Every phone design lands on the web too, and the canvas follows the build (`.cursor/rules/project-overview.mdc`).
- Update the docs a change affects in the same commit (`.cursor/rules/docs-maintenance.mdc` maps which).
- Issues live in GitHub Issues on this repository.

## Where things are

| Doc                                          | Covers                                                |
| -------------------------------------------- | ----------------------------------------------------- |
| [README.md](README.md)                       | What the app is and how the parts fit                 |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | System design and data flows                          |
| [docs/SETUP.md](docs/SETUP.md)               | Every env var, key and service, and the CI/CD secrets |
| [docs/WEB.md](docs/WEB.md)                   | The web app's design handoff, screens and routes      |
| [docs/DATABASE.md](docs/DATABASE.md)         | Schema, RLS and storage                               |
| [docs/AI.md](docs/AI.md)                     | The AI pipeline, wire contract, model and limits      |
| [AGENTS.md](AGENTS.md)                       | Agent rules and skills                                |
