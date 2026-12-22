# MoniCat AI backend (Go + Gin)

Stateless inference gateway. It receives AI requests from the phone and the web, sends them to [OpenRouter](https://openrouter.ai), and returns normalized extractions, chat replies and budget suggestions. It also proxies Google Places (New) shop search, so the Places key stays off the clients. It never touches the database. The phone decides on-device whether to insert a `proposed_transactions` row for review or, for a routine notification, a transaction directly.

## Endpoints

Every `/v1` route requires `Authorization: Bearer <supabase-user-jwt>`. Every AI route uses one model, `llm.Model` in `internal/llm/models.go` ([docs/AI.md](../../docs/AI.md#model-allocation)).

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/health` | Liveness (no auth), always 200. `authKeys` is `loaded` or `loading` |
| POST | `/v1/extract/text` | Transaction from free text |
| POST | `/v1/extract/image` | Transaction from a receipt image (base64 or URL) |
| POST | `/v1/extract/notification` | Transaction from an Android notification |
| POST | `/v1/chat/analyze` | Concise finance answer from a pre-aggregated snapshot |
| POST | `/v1/chat/step` | One step of agentic Ask Moni: an answer, or tool calls the app runs |
| POST | `/v1/budget/suggest` | Budget questions, then a suggested monthly amount |
| POST | `/v1/places/autocomplete` | Shop search suggestions in Malaysia (Google Places Autocomplete (New)) |
| POST | `/v1/places/details` | Coordinates and address of a picked place (Google Place Details (New), Essentials) |

Extraction responses are a discriminated union: `{ status: "ok", extraction }`, `{ status: "skipped", reason }`, or `{ status: "unavailable", reason }`. Chat analyze returns `{ status: "ok", reply, modelId }` or `{ status: "unavailable", reason }`. Chat step returns `{ status: "ok", kind: "answer", reply, modelId }`, `{ status: "ok", kind: "tools", calls, modelId }` or `{ status: "unavailable", reason }`. Its loop, caps, number check and rate limit are in [docs/AI.md](../../docs/AI.md#chat-step). Errors use `{ error, details? }`.

The tool list the model sees is `internal/chat/agent_tools.json`, generated from `@repo/core` and embedded with `go:embed`. Chat tests use their own `internal/chat/testdata/agent_tools.json`.

The wire contract is the Zod schemas in `@repo/types`. `internal/contract` decodes the golden fixtures in `packages/types/fixtures/ai/` into the Go structs with unknown fields refused, so a field either side lacks fails `go test`. `package.json` lists `@repo/types` so Turborepo reruns the Go tests when a fixture changes.

### Limits

- Every `/v1` route has a per-IP limit of 120 a minute, burst 30.
- The AI routes have a per-user limit of 20 a minute, burst 8, which protects the shared OpenRouter credit, and a 6 MiB body limit, which fits a base64 receipt.
- `/v1/chat/step` sits in its own route group without the AI limit middleware. The handler spends the AI limit (`RateLimiter.Admit`) only on a question's first step (empty `turns`), and that step grants `AGENT_MAX_ROUNDS` follow-up steps (`auth.Credits`) that later steps spend, both set in `newRouter`. A follow-up with no grant gets 429. The group caps bodies at 1 MiB.
- The Places routes have their own per-user limit of 60 a minute, burst 20, and a 16 KB body limit, so search as you type does not spend the AI limit.

### Places

`internal/places/` proxies Google Places API (New). Both endpoints return HTTP 200 with a `status`. A missing `GOOGLE_PLACES_API_KEY`, a Google error or timeout (4 s), or a reached daily cap or per-user allowance answers `{ "status": "unavailable" }`. An invalid body is a 400 `{ error, details? }`.

- `POST /v1/places/autocomplete` takes `{ input, sessionToken?, bias? }`. `input` is trimmed and must be 2 to 100 characters, and `sessionToken` is at most 64. `bias` is `{ latitude, longitude }` or null. It calls `places:autocomplete` with `includedRegionCodes: ["my"]`, `languageCode: "en"` and, when `bias` is given, a 5 km `locationBias` circle plus `origin`. It answers `{ status: "ok", predictions: [{ placeId, primaryText, secondaryText, distanceMeters }] }` with at most 5 place predictions, and drops query predictions. `secondaryText` and `distanceMeters` may be null.
- `POST /v1/places/details` takes `{ placeId, sessionToken? }`, and `placeId` is 1 to 300 characters. It sends `X-Goog-FieldMask: id,location,formattedAddress`, which keeps the call in the Place Details Essentials SKU. Do not add `displayName` or any Pro field. It answers `{ status: "ok", place: { placeId, latitude, longitude, address } }`, or `{ status: "not_found" }` when Google rejects the ID with 400 or 404.
- `PLACES_DAILY_CAP` (default 1000) limits each endpoint separately. The in-memory counter resets at midnight America/Los_Angeles, the same day as Google's quotas. It is global because Cloud Run runs one instance. The matching per-day quotas in Cloud Console are the hard cap ([docs/SETUP.md](../../docs/SETUP.md#places-search-backend)).
- `PLACES_USER_DAILY_CAP` (default 100) limits each user's calls per endpoint on the same Pacific day, so one account cannot spend the global cap for everyone. A call the allowance refuses does not count against `PLACES_DAILY_CAP`.

## CORS

The web app calls `/v1` from the browser. `CORS_ALLOWED_ORIGINS` (comma-separated exact origins, such as `https://app.example.com,http://localhost:3000`) lists the origins allowed to. Anything else, a path or a wildcard, stops startup with an error. `internal/cors` runs before auth, because a preflight carries no token. An allowed origin's preflight gets 204 with `Authorization, Content-Type` allowed and a 10-minute cache, every answer to it carries `Access-Control-Allow-Origin` and exposes `Retry-After`, and another origin's preflight gets 403. A request without `Origin` (the phone) is untouched. Unset, no browser origin is allowed.

## Auth

Supabase signs user access tokens with an asymmetric ES256 key. The backend verifies them statelessly against the project JWKS (`$SUPABASE_URL/auth/v1/.well-known/jwks.json`) with a 15-minute key cache. There is no shared JWT secret and no Supabase round-trip per request.

An unreachable JWKS does not stop the process. This matters when a free-tier Supabase project pauses and its hostname stops resolving ([docs/SETUP.md](../../docs/SETUP.md#a-paused-project)).

- Startup waits at most 5 s for the first fetch, then starts the server either way, so a healthy cold start serves its first request with keys.
- A background loop retries from 2 s, doubling up to 60 s, until a fetch returns at least one key. After that the JWKS cache refreshes on its own and keeps the last good keys when a refresh fails.
- Until keys load, a `/v1` request with a bearer token gets `503 { "error": "Auth keys are not loaded yet", "details": { "retryAfterSeconds": 30 } }` and `Retry-After: 30`. No request reaches a handler without a verified token (`internal/auth/keys_test.go`). The phone reads a 503 as `unavailable` and keeps the capture queued.

## Run locally

The web and the phone use the deployed backend, so run it only to work on it:

```bash
cp apps/backend/.env.example apps/backend/.env   # fill in SUPABASE_URL and OPENROUTER_API_KEY
pnpm --filter backend dev          # the server on :8080 and an ngrok tunnel for a phone
pnpm --filter backend dev:server   # localhost only
```

`dev` starts the server on `:8080` and, once the port listens, runs `ngrok http --url=slang-compound-landmass.ngrok-free.dev 8080`. It needs [ngrok](https://ngrok.com/) installed and signed in. Point the phone at `EXPO_PUBLIC_AI_API_URL=https://slang-compound-landmass.ngrok-free.dev`. From the repo root, `pnpm dev` runs it through Turborepo beside the Expo app.

To test with a real user token:

```bash
curl -X POST http://localhost:8080/v1/extract/text \
  -H "Authorization: Bearer $SUPABASE_ACCESS_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"text":"spent 25 ringgit on lunch with cash","wallets":[{"id":"<uuid>","name":"Cash"}]}'
```

## Test and lint

```bash
go test ./...
go vet ./...
go tool staticcheck ./...
```

`pnpm lint` runs `go vet` and staticcheck (a `tool` in `go.mod`, so its version is pinned in `go.sum`), and the gate fails on any staticcheck finding, unused code included.

`go test ./...` is offline. `cmd/server/router_test.go` drives every endpoint through the real router (`newRouter`) with a local JWKS (`internal/auth/authtest`) and a fake OpenRouter server, covering auth, validation, `ok`/`skipped`/`unavailable`, the retry and the per-user rate limit. `internal/places/handler_test.go` fakes Google: the request body, headers and field mask sent, the mapping, `not_found`, `unavailable`, the daily cap and the per-user allowance. `cmd/server/tracing_test.go` checks the Langfuse spans with an in-memory exporter: one trace per request with a generation per attempt, the trace id in `X-Trace-Id`, no base64 image in any span, and no content with capture off.

`pnpm test:live` calls the real OpenRouter API with `.env`'s `OPENROUTER_API_KEY`. It checks OpenRouter still serves `llm.Model`, then extracts from text, four notifications and the `cmd/server/testdata/receipt.png` receipt, and answers a chat question through `/v1/chat/analyze` and `/v1/chat/step`. Run it after changing models, prompts or keys. With Langfuse keys in `.env`, each request is traced under the `live-test` environment.

`pnpm eval:serve` serves the real router on `127.0.0.1:8787` for the eval runner in `evals/` (`cmd/server/eval_server_test.go`). A local signing key stands in for Supabase, the rate limit is off, and each request joins the caller's trace through its `traceparent` header. The runner starts it itself ([evals/README.md](../../evals/README.md)).

## Deploy (Google Cloud Run)

CI's Deploy backend job (`.github/workflows/ci.yml`) ships the backend after the gate passes, when `apps/backend` differs from the commit the live image was built from. It builds this Dockerfile, pushes the image to Artifact Registry tagged with the commit, and runs `gcloud run deploy --image` for the service `moni-ai-backend` in `asia-southeast3`. It signs in to Google Cloud as `github-deployer` through Workload Identity Federation (pool `github`, provider `monicat`), which trusts only this repository's id and `main`, so there is no key to rotate.

`asia-southeast3` (Bangkok) is the cheapest Cloud Run region near Malaysia. The service runs with min instances 0, max 1, concurrency 20, a 300 s request timeout, 1 CPU with startup boost and 256 MiB, and allows unauthenticated calls because the backend checks the JWT itself. Max 1 instance keeps the in-memory rate limits and the Places daily cap correct, and scale-to-zero is fine because the phone queues AI work. The startup probe is TCP on 8080. Check a deployed service with `GET /health`. Cloud Run's frontend answers `/healthz` itself with a 404 that never reaches the container.

The service's env vars are `SUPABASE_URL`, `CORS_ALLOWED_ORIGINS`, `LANGFUSE_BASE_URL` and `LANGFUSE_TRACING_ENVIRONMENT=production`. Its secrets come from Secret Manager: `OPENROUTER_API_KEY` (`openrouter-api-key`), `GOOGLE_PLACES_API_KEY` (`google-places-api-key`), `LANGFUSE_PUBLIC_KEY` (`langfuse-public-key`) and `LANGFUSE_SECRET_KEY` (`langfuse-secret-key`). Production sends no request content unless `LANGFUSE_CAPTURE_CONTENT=true` ([docs/AI.md](../../docs/AI.md#tracing)).

A deploy keeps the service's env and secrets, so a change to them is one manual update, for example:

```bash
gcloud run services update moni-ai-backend --region asia-southeast3 \
  --update-env-vars CORS_ALLOWED_ORIGINS=https://moni-web-plum.vercel.app,https://monicat.app,https://www.monicat.app,http://localhost:3000
gcloud run services update moni-ai-backend --region asia-southeast3 \
  --update-secrets GOOGLE_PLACES_API_KEY=google-places-api-key:latest
```
