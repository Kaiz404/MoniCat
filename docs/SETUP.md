# Setup reference

[CONTRIBUTING.md](../CONTRIBUTING.md) covers how to set up, run, test and ship, and what CI does. This file is the reference behind it: the env files, the keys and services each one needs, the Android release tooling, and the CI secrets.

## Supabase

API keys, JWT signing, migrations and the local stack: [supabase/README.md](../supabase/README.md).

### A paused project

Supabase pauses a free-tier project after about a week without activity. A paused project's hostname stops resolving, so sync and sign-in fail, and the backend cannot fetch its JWKS.

The symptoms:

- `dig +short <project-ref>.supabase.co` returns nothing.
- Backend logs repeat `auth: JWKS not loaded ... no such host`.
- `GET /health` returns `"authKeys":"loading"`, and AI requests get a 503 with `Auth keys are not loaded yet`.
- In the app, captures wait as Trying again, and Say it and Scan show "Moni can't read it right now". No capture is lost ([docs/AI.md](AI.md#when-the-backend-is-unavailable)).

To restore the project:

1. Open the project in the [Supabase Dashboard](https://supabase.com/dashboard) and select **Restore project**.
2. Wait until the project shows as active and `dig` returns an address.
3. Do not redeploy the backend. It retries the JWKS at least once a minute, and a new instance fetches it at start. Check that `GET /health` returns `"authKeys":"loaded"`. On Cloud Run use `/health`, because the Google frontend answers `/healthz` itself with a 404.
4. Open the app. Queued captures retry when it opens.

## Environment files

Each app reads one gitignored `.env`. Its `.env.example` lists every variable with a comment, so read the example for what a variable does. `pnpm env:pull` writes the public values of `apps/web/.env` and `apps/mobile/.env` from the GitHub Actions variables ([CONTRIBUTING.md](../CONTRIBUTING.md#set-up)). The owner keeps the full files, and the `MOBILE_ENV` secret is the full `apps/mobile/.env` that CI builds the Play build and the daily app with.

| File | Example | Read by |
| --- | --- | --- |
| `apps/mobile/.env` | `apps/mobile/.env.example` | Metro, `app.config.ts` at prebuild, `build-apk.sh` |
| `apps/mobile/.env.e2e` | `apps/mobile/.env.e2e.example` | The MoniCat E2E build, `seed.mjs`, `run-flows.sh`, the Edge Functions live check |
| `apps/web/.env` | `apps/web/.env.example` | Next.js |
| `apps/backend/.env` | `apps/backend/.env.example` | `pnpm --filter backend dev`, `test:live`, `eval:serve` |

### `apps/mobile/.env`

The Play build and the daily app set `EXPO_PUBLIC_AI_API_URL` to the Cloud Run backend, `https://moni-ai-backend-822716203653.asia-southeast3.run.app`. Empty, the app uses the mock AI client. For a local backend, use `http://10.0.2.2:8080` on the emulator or the ngrok URL from `pnpm --filter backend dev` on a phone.

`app.config.ts` reads Sentry through `apps/mobile/lib/observability/sentry-build.js`. With `EXPO_PUBLIC_SENTRY_DSN` set, prebuild adds `@sentry/react-native/expo` with `useNativeInit`, so `MainApplication.onCreate` starts the native SDK in every process, the headless capture one included. Without `SENTRY_AUTH_TOKEN` the plugin skips the source map upload, so local and EAS builds still pass. The Sentry organization stores data in the EU (Frankfurt), and its project has **Prevent Storing of IP Addresses** on. The MoniCat E2E build reports nothing unless `SENTRY_ENABLE_E2E=1`. `@sentry/react-native` is pinned above Expo's own pin, and `expo.install.exclude` in `apps/mobile/package.json` keeps `expo install --check` from downgrading it.

### `apps/mobile/.env.e2e`

Keep it in the main checkout. The scripts read the worktree's copy, then the main checkout's, then `.env`. It points at the dev project `yucjcjquwpwkgowzthhn`, which holds the e2e data. Read `SUPABASE_SECRET_KEY` with `npx supabase projects api-keys --project-ref yucjcjquwpwkgowzthhn --reveal`. The first `seed.mjs --reset` creates the e2e user.

### `apps/web/.env`

The web holds no secret key. `NEXT_PUBLIC_AI_API_URL` needs the web's origin in the backend's `CORS_ALLOWED_ORIGINS`.

### `apps/backend/.env`

`CORS_ALLOWED_ORIGINS` holds exact origins (`https://app.example.com`), with no path or wildcard. The backend refuses to start on anything else. Locally it is `http://localhost:3000`. On the Cloud Run service `moni-ai-backend` it is `https://moni-web-plum.vercel.app,https://monicat.app,https://www.monicat.app,http://localhost:3000`.

### Database types

After a migration, run `pnpm gen:db-types` (it needs a linked Supabase CLI) and commit `packages/types/src/database.ts`. A test in `@repo/types` fails when the file predates the newest migration.

## The web on Vercel

The web app is the Vercel project `moni-web` (team Kai's projects): root directory `apps/web`, framework Next.js, functions in `sin1`. Every environment has `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` and `NEXT_PUBLIC_AI_API_URL`. Production also has `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY` and the Sentry values ([Sentry](#sentry-web-errors)). CI deploys it on every push to `main`.

The production domain is `monicat.app` (registrar Spaceship; DNS: A `@` 76.76.21.21, CNAME `www` cname.vercel-dns.com). `www.monicat.app` and `moni-web-plum.vercel.app` serve it too. Supabase Auth's site URL is `https://monicat.app`. Its redirect allow list holds `https://monicat.app/**`, `https://www.monicat.app/**`, `https://moni-web-plum.vercel.app/**`, the localhost origins and the `moni://` deep links.

## Android release

### Daily app signing key

`build-apk.sh --preview` signs the daily app with its EAS keystore, so the build installs over the copy on the phone. To get the key on a new machine:

1. From `apps/mobile`, run `npx eas-cli credentials -p android`, pick the `preview` profile, then **credentials.json > Download**.
2. Move `apps/mobile/credentials/android/keystore.jks` to `~/.config/moni/signing/moni.jks`.
3. Write `~/.config/moni/signing/signing.properties` with `MONI_STORE_FILE`, `MONI_STORE_PASSWORD`, `MONI_KEY_ALIAS` and `MONI_KEY_PASSWORD` from `apps/mobile/credentials.json`.
4. Run `chmod 600` on both files, then delete `apps/mobile/credentials.json` and `apps/mobile/credentials/`.

The same key is the Play upload key. Play App Signing holds the key that signs what Play installs. Back up `moni.jks` and `signing.properties` off the machine, in a password manager or an encrypted drive. Without them the daily app can't be updated in place, and a new upload key needs a reset request to Google.

### Play upload bundle

The Play upload is an AAB built locally or in CI, not on EAS:

```bash
apps/mobile/scripts/device/build-apk.sh --release-aab
# built <sha>-release-aab ~/.cache/moni-apk/<sha>-release-aab/app-release.aab in <n> s
# versionCode <n>
```

It builds `com.monicat.android` from `.env` only, as `--preview` does, for `arm64-v8a`, `armeabi-v7a` and `x86_64`, and signs it with the upload key. Sentry reports with environment `production`. The versionCode is the minutes since 2026-01-01 UTC, so each build is higher than every earlier upload. A cached build for the same commit keeps its code, which Play refuses a second time. The versionName is `version` in `app.json`.

Every signing certificate's SHA-1 must be on the Android OAuth client for `com.monicat.android` and on the Android Maps key restriction, or Google sign-in and the map fail for Play installs. The registered ones are the app-signing key `92:92:D1:89:CB:91:F6:58:5C:20:C2:0E:CA:96:4A:C0:E5:42:D5:97` (OAuth client "Moni Android (Play signing)" and the Maps key) and the upload key `C9:21:65:07:48:DB:90:24:E7:AA:ED:2C:A7:2C:7B:4A:37:E8:B6:7D`. Play signs for Android 17 and later with two more keys, a classical one (`2A:8E:AA:16:57:B9:2F:E1:12:3F:82:36:30:B4:48:31:B5:A6:E5:6C`) and a post-quantum one (`11:86:3F:97:12:E4:82:A4:0D:AC:0B:37:66:AA:81:0E:CE:ED:13:C7`), which Google says to register as well. To read the app-signing SHA-1 from an installed Play copy, pull it with `adb shell pm path com.monicat.android` and run `apksigner verify --print-certs base.apk`. A wrong SHA-1 fails sign-in with "This android application is not registered to use OAuth2.0".

### Play publishing

`scripts/release/android.sh` is the one release command, and `scripts/release/play.mjs` talks to the Google Play Developer API for `com.monicat.android`. CI's Deploy mobile job runs `android.sh` when a push changes the native fingerprint. Run it by hand only when Actions is down.

The service account's JSON key is `~/.config/moni/play-service-account.json` (or the path in `MONI_PLAY_KEY`), `chmod 600`, never committed, backed up with the signing key. The service account lives in Google Cloud project `moni-487408` and has **Release apps to testing tracks** on Moni in Play Console. A 401 or 403 from `play.mjs` names the account and this permission. To check the key:

```bash
node scripts/release/play.mjs status    # every track, its releases, versionCodes and rollout fractions
```

Release HEAD to internal testing from a clean checkout whose HEAD is on `origin/main` (`--allow-branch` lifts that):

```bash
scripts/release/android.sh --dry-run    # everything but the upload, the tag and the push
scripts/release/android.sh              # [--track <id>] [--notes <text>]
```

`android.sh` does these steps:

1. Checks out the commit in the build worktree `~/projects/moni-build` (`MONI_BUILD_DIR`), creating it when missing and refusing it when dirty.
2. Runs `gate.sh` there, unless `--no-gate`.
3. Builds a fresh AAB with `build-apk.sh --release-aab` and checks that `jarsigner` verifies it, that its only signer is the upload key in `signing.properties`, and that its manifest is `com.monicat.android` with the built versionCode.
4. Uploads it with release notes. The notes default to the `feat`, `fix` and `perf` commit subjects since the previous `android/*` tag, cut at whole lines to Play's 500 characters. While the app has no rolled-out release, Play accepts only drafts, and `play.mjs` sends a draft.
5. Pushes an annotated tag `android/v<versionName>+<versionCode>` that records the build's EAS Update runtime as a `runtime <fingerprint>` line, which `ota.sh` reads.
6. Uploads the bundle's embedded JS with `eas update:embedded:upload`, so an update reaches a fresh install as a small patch.
7. Checks that Sentry holds the build's source maps for release `com.monicat.android@<versionName>+<versionCode>`, dist `<versionCode>`, with `SENTRY_AUTH_TOKEN` from `apps/mobile/.env`. It warns when they are missing or Sentry is unreachable.

To move the same versionCodes past internal without a new upload, use `promote`. Track ids are `internal`, `alpha` (the first closed testing track), `beta`, `production`, or a custom closed track's id from `status`:

```bash
node scripts/release/play.mjs promote --from internal --to alpha
node scripts/release/play.mjs promote --from alpha --to production    # a staged rollout, 5% unless --fraction <f>
node scripts/release/play.mjs rollout --track production --fraction 0.2    # 1 completes it
node scripts/release/play.mjs halt --track production
node scripts/release/play.mjs resume --track production
```

Widen a production rollout (5%, 20%, 50%, 100%) only after a day with no new crash in Sentry for that release.

### APK download

https://monicat.app links to `monicat.apk` on the latest GitHub Release. It is the universal APK that Play signs from each uploaded AAB with the app signing key, so Google sign-in and Maps work and Play can later update the install in place. `apk.sh` publishes it on the newest `android/v*` tag's release, and does nothing when the release already has it. CI's Deploy mobile job runs it on every push to `main`. By hand, with `gh` signed in:

```bash
scripts/release/apk.sh --dry-run    # everything but the publish
scripts/release/apk.sh              # [--file <path>]
```

Play's automatic protection (Play Console, **Protected with Play**) must be off for the build. With it on, Play adds an installer check, and a copy from the website opens the Play Store instead of MoniCat. `apk.sh` refuses such an APK. Turning it off applies to new uploads only, so release a new build after.

Without the service account key, download the APK in Play Console (**App bundle explorer > Downloads > Signed, universal APK**) and pass it with `--file`.

### Over-the-air updates

EAS Update ships JavaScript to installed builds without Play. Each build asks one channel: `production` is the Play build, `preview` is the daily app from `build-apk.sh --preview`, and `e2e` is MoniCat E2E. The app checks at launch in the background and runs a new update from the next launch, so a tester gets a fix on their second open. Profile › Check for updates fetches it at once and restarts into it, and the line above it gives the running commit and its age. Tap that line to copy the update id and runtime, and compare them with the ones `ota.sh` printed. An install whose native code is older than the update never gets it; it needs a new build. A native change needs a Play release: a new native module, a config plugin, a native setting in `app.json`, or an SDK upgrade.

Sign in once with `eas login` as `kaiz404`, or set `EXPO_TOKEN`. `eas channel:create <name>` makes a missing channel.

CI publishes every push to `main` to `preview`, and to `production` when the native fingerprint is unchanged. To ship by hand when Actions is down, run this from a clean checkout whose HEAD is on `origin/main`:

```bash
scripts/release/ota.sh --message "fix: wallet names wrap"                     # production, the Play build
scripts/release/ota.sh --channel preview --message "fix: wallet names wrap"   # the daily app
```

`ota.sh` resolves the runtime, the fingerprint of the native project and its config. For `production`, it compares that runtime with the one in the newest `android/v*` tag. If they differ, it stops with `this needs a Play release`. Otherwise it runs the gate, publishes, and uploads the update's source maps to Sentry.

To roll back:

```bash
scripts/release/ota.sh --rollback                         # back to the JS inside the testers' Play build
scripts/release/ota.sh --rollback --to <update group id>  # back to an earlier good update
```

A rollback reaches each tester on the same schedule as an update: fetched at one launch, running from the next.

The Expo account is on the Free plan: 1,000 monthly active users of updates, with no overage. A user counts once a billing cycle when their install downloads an update. Past 1,000, the other installs get no updates until the next cycle. Check the count at expo.dev > kaiz404 > Usage, and move to Starter ($19 a month for 3,000) when a month passes about 800. Code signing needs the Production plan, so updates are not signed.

#### Try a pull request on the phone

CI's PR preview job runs after the gate on a pull request from a branch of this repository. It publishes the branch as EAS Update branch `pr-<n>` and comments a QR code on the PR, editing that comment on each push. A fork's PR never runs it, because it uses the `EXPO_TOKEN` secret.

1. Install the MoniCat E2E dev client once: `build-apk.sh --dev`, then `install.sh <key>` ([apps/mobile/README.md](../apps/mobile/README.md)). A test run installs the test release over it, so install the dev client again after one.
2. Scan the QR in the PR's comment with the phone's camera. It opens the update without Metro.

The PR's runtime must equal the dev client's, so a PR that changes native code needs a dev client built from that PR. The job's env repeats the settings that change the fingerprint (`APP_VARIANT=e2e`, the Maps key, and the Google web client ID), so keep the `ANDROID_GOOGLE_MAPS_API_KEY` secret and the `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` variable equal to `apps/mobile/.env`. A mismatch shows as a runtime error in the dev client, and the comment prints the PR's runtime to compare.

## WSL Android toolchain

For local Android builds on Windows, clone the repo into the WSL filesystem (`~/Moni`, not `/mnt/c/...`) and run every install, prebuild and Gradle command from WSL.

```bash
# packages (Ubuntu)
sudo apt install -y build-essential openjdk-17-jdk unzip wget git curl usbutils

# Android command-line tools in ~/Android/Sdk (Expo prebuild prints the platform and NDK versions)
mkdir -p ~/Android/Sdk/cmdline-tools
# download and unzip Google's commandlinetools-linux zip to ~/Android/Sdk/cmdline-tools/latest

# ~/.bashrc
export JAVA_HOME=/usr/lib/jvm/java-17-openjdk-amd64
export ANDROID_HOME=$HOME/Android/Sdk
export PATH=$PATH:$ANDROID_HOME/cmdline-tools/latest/bin:$ANDROID_HOME/platform-tools

sdkmanager --licenses
sdkmanager "platform-tools" "platforms;android-36" "build-tools;36.0.0" "ndk;27.1.12297006" "cmake;3.31.6"
```

For a USB phone, install [usbipd-win](https://learn.microsoft.com/en-us/windows/wsl/connect-usb) on Windows, run `usbipd list` and `usbipd bind --busid <ID>` once from an admin PowerShell, then `usbipd attach --wsl --busid <ID>` each session. Add the udev rule in WSL once:

```bash
sudo tee /etc/udev/rules.d/51-android.rules << 'EOF'
SUBSYSTEM=="usb", ENV{DEVTYPE}=="usb_device", MODE="0666", GROUP="plugdev"
EOF
sudo udevadm control --reload-rules && sudo udevadm trigger
```

`adb devices` lists the phone as `device`, not `no permissions`. Xiaomi phones also need **Install via USB** in Developer options.

### Phone over Tailscale

The device scripts in `apps/mobile/scripts/device/` reach the phone over Tailscale. Day-to-day use: [apps/mobile/README.md](../apps/mobile/README.md#the-phone-and-its-builds). Agents follow the `moni-device` skill (`.claude/skills/moni-device/SKILL.md`).

In WSL, install these tools:

- nvm with node 22: `nvm install 22`. `env.sh` runs `corepack enable` once, so `pnpm` resolves inside WSL and not to the Windows shim under `/mnt/c/`.
- Maestro 2.11.0: `curl -fsSL https://get.maestro.mobile.dev | MAESTRO_VERSION=2.11.0 bash`.
- JDK 17 and adb 37 from `platform-tools`, as in the toolchain above.

On Windows, run Tailscale and set `networkingMode=mirrored` under `[wsl2]` in `%UserProfile%\.wslconfig`, so WSL shares the tailnet.

On the phone, do these steps once:

1. In **Developer options**, turn on **USB debugging**, **USB debugging (Security settings)**, **Install via USB**, and **Wireless debugging**. HyperOS needs the security setting for injected input.
2. In **Wireless debugging**, tap **Pair device with pairing code**. In WSL, run `adb pair <ip>:<pairing-port>` with the address the dialog shows, then enter the code.
3. In the Tailscale app, set battery use to **No restrictions** and turn on **Autostart**.
4. In the Tailscale admin console, turn on **Send files** so `taildrop.sh` works.
5. In **Developer options**, turn on **Stay awake**, so the screen stays on while the phone charges and does not lock during a Maestro run.

`pnpm --filter moni dev:tailscale` serves Metro on the tailnet; open `http://<tailscale-ip>:8081` in the dev build.

Android picks a new port after each reboot and each time Wireless debugging turns on again. Turn on **Wireless debugging**, read the port, and run `apps/mobile/scripts/device/connect.sh 100.127.128.74:<port>`.

## Google Maps

The phone's spending map (`apps/mobile/app/map.tsx`, `apps/mobile/app/place/[id].tsx`) uses the Maps SDK for Android. `app.config.ts` injects `ANDROID_GOOGLE_MAPS_API_KEY` (and `IOS_GOOGLE_MAPS_API_KEY` for iOS) into the native `react-native-maps` configuration at prebuild, so a key change needs a new dev client. A build with no key reads **Map unavailable** on the map pages. A grey or blank map means a missing or wrongly restricted key.

Anyone can read the Android key from an installed APK, so its Google Cloud restrictions are its only guard: Maps SDK for Android only, the packages `com.monicat.android` and `com.monicat.android.e2e`, and the SHA-1 of every signing certificate that builds the app.

The web draws the same map with the Maps JavaScript API on Where you spend and a Maps Static API image on Home's tile, both styled from `@repo/design`'s map styles. It uses its own browser key, `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY`, restricted to those two APIs and to the web's origins as **Websites**: `https://moni-web-plum.vercel.app/*`, `https://moni-web-*.vercel.app/*` for previews, the custom domains, and `http://localhost:3000/*`. Without the key, or when Google refuses it, both maps read **Map unavailable** and the pins still show. Costs: `docs/research/maps-places-auth-costs-2026-11.md`.

## Sentry (web errors)

The web reports errors to Sentry (EU region, Developer plan) only when `NEXT_PUBLIC_SENTRY_DSN` is set. Unset, as in local, test and e2e builds, the SDK is never downloaded and `next.config.js` is not wrapped. The Vercel project sets it for production, with `SENTRY_ORG`, `SENTRY_PROJECT` and `SENTRY_AUTH_TOKEN` (an org auth token with the source map scopes), so the build uploads the browser source maps and deletes them from the output. Without the token the build passes and uploads nothing. The Sentry project keeps **Prevent storing of IP addresses** on as a second guard.

`apps/web/src/lib/sentry.ts` decides what is sent. It sends no IP, cookies, headers but the user agent, query strings, request bodies, local variables, console or click breadcrumbs, or time zone. The user is the Supabase user id only. There is no tracing and no session replay, and offline and network errors are dropped.

## Places search (backend)

Shop search calls Google Places API (New) through the Go backend, so the Places key never ships in an app. Without `GOOGLE_PLACES_API_KEY` the server starts and both Places endpoints answer `{ "status": "unavailable" }`. Endpoint contract: [apps/backend/README.md](../apps/backend/README.md#places).

The key's rules:

- It is a separate server key whose API restriction is **Places API (New)** only. Cloud Run has no fixed egress IP, so its application restriction is **None**, and it lives in Secret Manager as `google-places-api-key`.
- Never enable Places on the Android Maps key. Anyone can extract that key from the APK.
- The hard cap is the per-day quota for Autocomplete requests and for Place Details requests under **APIs & Services > Places API (New) > Quotas**, for example 1,000 each. Google's quota day ends at midnight Pacific time. A budget alert under **Billing > Budgets & alerts** sends email only and caps nothing.
- `PLACES_DAILY_CAP` (default 1000) mirrors the console quota in the backend, so the app gets `unavailable` instead of a Google error. Keep it at or below the console quota. `PLACES_USER_DAILY_CAP` (default 100) is each user's share per endpoint per day.

## Google Sign-In

The phone signs in with `@react-native-google-signin/google-signin` and `supabase.auth.signInWithIdToken`, which needs a dev client. The web signs in with `signInWithOAuth`.

Google Cloud OAuth clients:

1. The **Web application** client. Its client ID and secret are in **Supabase Dashboard > Auth > Providers > Google**, and its ID is `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID`.
2. An **Android** client per package (`com.monicat.android`, `com.monicat.android.e2e`), with the SHA-1 of each keystore that signs an installed build: the Play keys above, the local debug keystore `apps/mobile/android/app/debug.keystore`, and the CI debug keystore in `ANDROID_DEBUG_KEYSTORE_BASE64`.
3. For iOS builds, an **iOS** client whose reversed client ID is `EXPO_PUBLIC_GOOGLE_IOS_URL_SCHEME`.

The hosted Supabase project's Google provider has **Skip nonce check** on, which native sign-in needs. The local `supabase/config.toml` has `skip_nonce_check = false`; set it to `true` to test Google sign-in against the local stack.

`signInWithOAuth` returns to `<origin>/auth/callback`, so each web origin's callback is in **Supabase > Auth > URL Configuration > Redirect URLs** ([The web on Vercel](#the-web-on-vercel)). Without it, Supabase sends Google sign-in back to the Site URL. Google redirects to Supabase's own callback, which the Web application client already lists, so a new web origin needs no change on Google's side. Email confirmation and password-reset links use the same allow list.

## CI/CD

What CI runs on a push, and how to watch or roll back a release: [CONTRIBUTING.md](../CONTRIBUTING.md#ship). Every deploy job converges on `main`'s state, so a rerun is safe.

CI reads these from **Repository > Settings > Secrets and variables > Actions**. Only the owner changes them. Collaborators need write access to read the variables that `pnpm env:pull` uses, and never need the secrets.

| Kind | Name | Used by |
| --- | --- | --- |
| Variable | `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `NEXT_PUBLIC_AI_API_URL`, `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY` | The gate's web build and `pnpm env:pull`. Keep them equal to the Vercel project's. |
| Variable | `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `EXPO_PUBLIC_AI_API_URL`, `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID`, `EXPO_PUBLIC_REVENUECAT_API_KEY` | PR preview, the Android debug build and `pnpm env:pull`. They are compiled into the app, so they never hold a private credential. |
| Variable | `SUPABASE_PROJECT_REF`, `VERCEL_ORG_ID`, `VERCEL_PROJECT_ID` | Where the deploy jobs deploy. |
| Variable | `GCP_WORKLOAD_IDENTITY_PROVIDER`, `GCP_DEPLOY_SERVICE_ACCOUNT` | Deploy backend: the Workload Identity provider and the `github-deployer` service account it signs in as. Not secrets. |
| Secret | `SUPABASE_ACCESS_TOKEN` | Deploy Supabase: a personal access token of a member of the Supabase project. |
| Secret | `VERCEL_TOKEN` | Deploy web: a token scoped to the team that owns `moni-web`. |
| Secret | `MOBILE_ENV` | Deploy mobile: the whole `apps/mobile/.env` the Play build and the daily app are built with. |
| Secret | `ANDROID_UPLOAD_KEYSTORE_BASE64`, `ANDROID_SIGNING_PROPERTIES` | Deploy mobile: the upload key `moni.jks` as Base64, and `signing.properties` without its `MONI_STORE_FILE` line ([Daily app signing key](#daily-app-signing-key)). |
| Secret | `PLAY_SERVICE_ACCOUNT_JSON` | Deploy mobile: the Play service account's JSON key ([Play publishing](#play-publishing)). |
| Secret | `EXPO_TOKEN` | Deploy mobile and PR preview. |
| Secret | `ANDROID_GOOGLE_MAPS_API_KEY` | PR preview and the Android debug build. |
| Secret | `ANDROID_DEBUG_KEYSTORE_BASE64` | The Android debug build: a stable debug keystore, so CI APKs keep one SHA-1 for the Maps and OAuth restrictions. |

To rotate a secret, set it again from its source without printing it, for example `gh secret set MOBILE_ENV < apps/mobile/.env`.

To make a new CI debug keystore, generate it outside the repository, record its SHA-1 in Google Cloud beside the local debug SHA-1, and set its Base64 text as `ANDROID_DEBUG_KEYSTORE_BASE64`:

```bash
keytool -genkeypair -keystore moni-ci-debug.keystore -alias androiddebugkey -storepass android -keypass android -keyalg RSA -keysize 2048 -validity 10000 -dname "CN=Android Debug,O=Android,C=US"
keytool -list -v -keystore moni-ci-debug.keystore -alias androiddebugkey -storepass android
base64 -w0 moni-ci-debug.keystore | gh secret set ANDROID_DEBUG_KEYSTORE_BASE64
```
