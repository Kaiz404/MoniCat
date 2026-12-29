# moni-device reference

Every device script, its flags and exit codes, the two apps on the phone, the e2e APK and data, and Maestro flows. [SKILL.md](SKILL.md) says when to use each.

## Drive the phone over Tailscale

The scripts in `apps/mobile/scripts/device/` let an agent or a person drive a phone from WSL over Tailscale, with no USB cable. They default to the owner's Redmi Note 13 Pro 5G, Tailscale name `redmi-note-13-pro-5g` at `100.127.128.74`. Set up the toolchain and the phone once, per [docs/SETUP.md § Phone over Tailscale](../../../docs/SETUP.md#phone-over-tailscale).

Android shows the adb port under **Developer options > Wireless debugging > IP address & Port**. The port changes each time Wireless debugging turns on and after every reboot. Connect once with the current port:

```bash
source apps/mobile/scripts/device/env.sh
apps/mobile/scripts/device/connect.sh 100.127.128.74:40945
apps/mobile/scripts/device/doctor.sh
```

The last line of `doctor.sh` is `OK device 100.127.128.74:40945 android 16 hyperos OS3.0`.

`connect.sh` saves the serial it reached in `~/.local/share/moni-device/serial`, so later scripts and `connect.sh` with no argument use the same port. Each script resolves the serial in this order: an exported `MONI_DEVICE_SERIAL`, the saved serial, then `100.127.128.74:5555`. A serial with no port gets port 5555. `env.sh` replaces a `MONI_DEVICE_SERIAL` that is set but not exported, so export it or put it before the command, as in `MONI_DEVICE_SERIAL=100.127.128.74:40945 apps/mobile/scripts/device/doctor.sh`.

Run each phone command through `with-device.sh`. It waits for the device lock, so only one lane uses the phone at a time. Then it runs `doctor.sh` and the command:

```bash
apps/mobile/scripts/device/with-device.sh --pr v1 --lane smoke -- apps/mobile/scripts/device/screenshot.sh /tmp/home.png
```

The scripts and their exit codes:

- `env.sh` puts `apps/mobile/scripts/device/bin`, `$ANDROID_HOME/platform-tools`, Maestro, and nvm node 22 at the front of `PATH`, in that order, and sets `MONI_DEVICE_SERIAL`. `bin/adb` runs the real `adb` without the lock's file descriptor, so an adb server that starts during a lane never holds the lock. It runs `corepack enable` when node 22 has no `pnpm` yet, and it creates `~/.local/share/moni-device/`. Source it from bash.
- `connect.sh [host[:port]]` runs `adb connect` up to three times and saves the serial once the state is `device`. A host with no port gets port 5555. When the serial changes, it disconnects the old one. It exits 0 when connected, 2 for a bad argument such as a port that is not a number, and 3 when adb is down.
- `doctor.sh [--toolchain]` checks the hold file, adb 37, Java 17 or later, a Windows adb server on port 5037, Tailscale status and ping, the device state, a wake key without `SecurityException`, a battery above 30 percent, and Maestro 2.11.0. On the phone, it sends only the wake key. On the computer, it sources `env.sh`, and its first `adb` call starts the adb server when none runs. `--toolchain` also prints the tool paths and fails when one resolves under `/mnt/`. It exits 0 when every check passes and 1 otherwise.
- `with-device.sh [--pr <id>] [--lane <name>] [--skip-doctor] -- <command>` waits up to 45 minutes for `redmi.lock`, writes the holder to `redmi.owner`, which keeps the last 200 holders, runs `doctor.sh`, starts the adb server, then runs the command with `ANDROID_SERIAL` set, so a plain `adb` call reaches the phone. The lock stays taken until the command and every process it started have exited. A process the command leaves running keeps the phone locked until it exits. `--pr` and `--lane` default to `MONI_PR_ID` and `MONI_LANE`. Use `--skip-doctor` to run `connect.sh` under the lock. A `with-device.sh` call inside a locked command runs at once without the lock. If the script gets `TERM`, `INT`, or `HUP`, it sends `TERM` to the command's process group, waits up to 10 s, and then sends `KILL`. If the script itself gets `kill -9`, the command keeps running and keeps the lock until it exits. It exits 4 on an operator hold, 5 when the lock wait times out, 6 when `doctor.sh` fails, and otherwise with the command's code.
- `screenshot.sh <out.png>` saves a screenshot as a PNG. It exits 1 when the phone returns no PNG.
- `taildrop.sh <file>` sends a file to the phone with Taildrop, for when adb is down.

The lock, the owner log, and the saved serial live in `~/.local/share/moni-device/`. To keep agents off the phone while you use it, run `touch ~/.local/share/moni-device/hold`. Delete the file to let them back on.

`doctor.sh` prints `note keyguard showing` when the phone is locked. The scripts never unlock the phone, so unlock it before a lane drives an app.

Keep the Windows adb server stopped. With mirrored networking, Windows and WSL share `127.0.0.1:5037`, so only one adb server can run. If `doctor.sh` reports `port-5037 held by Windows`, run `adb.exe kill-server` on Windows, then `connect.sh` in WSL.

To test the scripts, run `bash apps/mobile/scripts/device/test/device-scripts.test.sh`. The tests need the WSL toolchain above but not the phone.

## Two apps on the phone

| App | Package | Build | Used for |
| --- | --- | --- | --- |
| **MoniCat** | `com.monicat.android`, schemes `monicat` and `moni` | Preview: release, code built in, real AI, `.env` | The owner's daily use, with real data |
| **MoniCat E2E** | `com.monicat.android.e2e`, schemes `monicat-e2e` and `moni-e2e` | Dev client (`build-apk.sh --dev`, `pnpm android`) or the test release (`build-apk.sh`) | Development and agent tests on the e2e user |

`APP_VARIANT=e2e` switches `app.config.ts` to the E2E name, package, and scheme. Without the variable the config is the daily app's. `pnpm dev`, `start`, `android`, `ios`, and the EAS `development` profile set it, so a dev build never lands on the daily app.

For development, install the dev client once with `build-apk.sh --dev` and `install.sh <key>`, then run `apps/mobile/scripts/device/dev-server.sh` (Metro over Tailscale, real AI, `.env.e2e`). A test run installs the test release over it, so install the dev client again afterwards.

To update the daily app, from a worktree:

```bash
apps/mobile/scripts/device/build-apk.sh --preview
apps/mobile/scripts/device/with-device.sh -- apps/mobile/scripts/device/install.sh --preview <key>
```

- `--preview` builds `com.monicat.android` as a release from `.env` only (worktree, then main checkout) on the real AI, then re-signs it with `apksigner` using the EAS keystore named in `~/.config/moni/signing/signing.properties` (override with `MONI_SIGNING`). The daily app was first installed from an EAS build, so only that key can update it in place. It exits 5 when the file is missing; see `docs/SETUP.md`. The key ends in `-preview`.
- `--release-aab` is the Google Play upload: the same app and env as `--preview`, built with `bundleRelease` for `arm64-v8a`, `armeabi-v7a` and `x86_64`, its debug signature removed with `zip -d` and replaced by the upload key with `jarsigner` (override with `MONI_JARSIGNER`). It writes `app-release.aab` under a key ending in `-release-aab` and prints `versionCode <n>`, the minutes since 2026-01-01 UTC (override with `MONI_VERSION_CODE`), passed to Gradle as `moniVersionCode`, which `plugins/with-version-code-property.js` writes into `defaultConfig`; a property, so a new code changes neither the native fingerprint nor prebuild. Release it with `scripts/release/android.sh`, below.
- Every release build (the e2e APK, `--preview`, `--release-aab`) is shrunk by R8, on by default since SDK 58. Code a library creates by reflection needs a keep rule in `app.json` › `expo-build-properties` › `android.extraProguardRules`, or the app crashes at launch with a `NoSuchMethodException` or `ClassNotFoundException`; WorkManager's Room database is the one kept today. After a native dependency change, run a release build on a phone before shipping it.
- `install.sh --preview <key>` installs only `com.monicat.android`, with `install -r` and no `-d`, clear, uninstall, or permission grants, so the app keeps its data. It records the key in `/data/local/tmp/moni-preview.sha`, which the `moni-issues` skill reads for an issue's build.

A push to `main` that changes the native fingerprint releases to Google Play's internal track from CI ([docs/SETUP.md](../../../docs/SETUP.md#cicd)). To release by hand, from a clean checkout whose HEAD is on `origin/main`:

```bash
scripts/release/android.sh --dry-run   # then without --dry-run
node scripts/release/play.mjs status
```

- `android.sh` checks the commit out in `~/projects/moni-build` (`MONI_BUILD_DIR`), runs the gate there, deletes the cached `<sha>-release-aab` so the versionCode is fresh, builds with `--release-aab`, checks the signature (`jarsigner -verify`, one signer, its SHA-1 equal to the upload key's from `signing.properties`) and the manifest (`aab.mjs` decodes the bundle's protobuf `AndroidManifest.xml`: package and versionCode), uploads to internal with `play.mjs`, tags `android/v<versionName>+<versionCode>`, and checks Sentry's artifact bundles for that release and dist.
- `android.sh` also unzips `base/assets/index.android.bundle`, `app.manifest` and `fingerprint` from the AAB. The `fingerprint` file is the build's EAS Update runtime; `android.sh` refuses when `scripts/release/runtime.sh` computes a different one, writes it into the tag, and after the upload sends the bundle and manifest to `eas update:embedded:upload --channel production`.
- `apk.sh` puts the Play-signed universal APK of the newest `android/v*` tag on its GitHub Release as `monicat.apk`, after checking its signer and versionCode (`docs/SETUP.md` › APK download).
- `ota.sh` publishes this checkout's JS to a channel, or rolls the channel back (`docs/SETUP.md` › Over-the-air updates). The runtime is a fingerprint of the native project and the resolved app config, and the config changes with the env (the channel header, the Maps key, the Sentry plugin), so `runtime.sh` and the publish load the env `build-apk.sh` gives that channel's builds. The gate runs before that env is loaded, because the Jest route tests fail with it set. `app.config.ts` reads the channel from `MONI_UPDATE_CHANNEL` (`production` or `preview`, set by `build-apk.sh`) or `APP_VARIANT=e2e`; a build with neither, such as CI's debug APK, has updates off. The decisions live in `scripts/release/ota.mjs`, tested by `ota.test.mjs` on eas-cli's real JSON; every script runs eas-cli as `npx eas-cli@28.3.1`.
- `play.mjs` has no dependencies: it signs an RS256 JWT for the service account with `node:crypto`, trades it for an access token, and makes each command one edit (insert, change, commit; deleted on failure). `upload` refuses a versionCode not above the track's highest. `promote`, `rollout`, `halt` and `resume` change track releases without uploading. Its tests (`scripts/release/play.test.mjs`) run in the gate's `verify-scripts` check. Setup and commands: `docs/SETUP.md` › Play publishing.

## The e2e APK

Agents test a release build of **MoniCat E2E** that runs without Metro.

```bash
apps/mobile/scripts/device/build-apk.sh          # prints: built <key> <apk> in <n> s, or cached <key> <apk>
apps/mobile/scripts/device/with-device.sh --pr v3 --lane smoke -- apps/mobile/scripts/device/install.sh <key>
```

- `build-apk.sh [--clean-prebuild] [--allow-main] [--dev | --preview | --release-aab]` builds the arm64 release APK and copies it to `~/.cache/moni-apk/<key>/app-release.apk` with a `build.json` that records the SHA, the versionCode (AAB only), the byte count, and the build seconds. The key is the `HEAD` SHA, or `<sha>-dirty-<hash>` when `apps/mobile`, `packages`, or the lockfile has changes. A key that is already cached with the same env returns at once. The script runs `expo prebuild --clean` only when the Expo native fingerprint differs from the one saved in `android/.moni-fingerprint`, so a JS-only change goes straight to Gradle. It refuses to run in the main checkout, where prebuild would rewrite your `android/` folder, unless you pass `--allow-main`. It exits 3 on that refusal.
- The build reads `.env.e2e`, then `.env`, from this worktree and then from the main checkout, and the first value it reads for a key wins. `EXPO_PUBLIC_AI_API_URL` defaults to empty, so the e2e app uses the mock AI client. The main checkout's `.env.e2e` holds the dev project's keys and the e2e user, per `.env.e2e.example`.
- In the e2e build, `app.config.ts` sets `extra.appVariant` to `e2e`, and `isE2eBuild()` in `lib/app-variant.ts` reads it. The mock AI client (`lib/ai/client/mock.ts`) then answers the inputs in `lib/ai/client/mock-fixtures.ts` with fixed results: the sentence "paid 6 ringgit parking at KLCC" (Say it and chat), any scanned image (the mamak receipt in `apps/mobile/.maestro/fixtures/`), a Maybank "You've spent RM… at …" alert, and "How much on Transport this month" in chat. Other input, and every input in the daily build, stays `unavailable`. `lib/ai/client/__tests__/mock.test.ts` checks both builds.
- `install.sh <key>` installs only `com.monicat.android.e2e` and exits 3 for any other package. It skips the install when `/data/local/tmp/moni-e2e.sha` on the phone already holds the key, then grants each of the camera, microphone, location, and notification permissions that the APK requests. The app does not request `POST_NOTIFICATIONS` today, so the script skips it. It exits 4 when `adb install` fails or takes longer than `MONI_INSTALL_TIMEOUT` seconds, default 300. The first install of a new package can wait on a **Google Play Protect** "Send app for a security check?" dialog or an **Install via USB** prompt, and only the person holding the phone can answer it.
- `perf.sh --sha <key> [--flow <flow.yaml>] [--out perf.json] [--runs 10]` installs the key, then writes `coldStartMs`, the median `TotalTime` of `am start -W` after `am force-stop`, with `apkBytes` and `bundleBytes`. With `--flow`, it keeps Maestro's driver apps installed (`install-driver.sh`, `--no-reinstall-driver`), runs the flow, records `frames`, `jankyPct`, `p50Ms`, `p90Ms`, `p95Ms`, and `p99Ms` from `dumpsys gfxinfo`, and keeps the raw output beside the JSON as `<out>.gfxinfo.txt`. `apps/mobile/.maestro/flows/perf/zoom-ranges.yaml` changes Home's chart range fast by taps and glides, and `zoom-shots.yaml` screenshots every range for a before and after comparison. It exits 7 when the battery is above 40 C.
- `perf-compare.mjs base.json head.json --rule <metric>=<limit>` prints one line per metric and exits 1 when a rule fails. A limit of `N` caps the head value, `+N` caps the increase, and `+N%` caps the increase relative to the base.
- `screenrecord.sh <seconds> <out.mp4>` records the screen for up to 180 s and pulls the MP4.
- `review-pair.sh <slug> <Board> <device.png> [--out <dir>]` copies the board render `~/.local/share/moni-canvas/renders/r6/all/<Board>.png` and a device screenshot to `<dir>` (default `~/.local/share/moni-runs/review/`) as `<slug>-board.png` and `<slug>-device.png`, for side-by-side review. It exits 3 for an unknown board and lists the boards it has.

## E2E data

The e2e app signs in as one dedicated user, `E2E_EMAIL` in `.env.e2e`, on the dev Supabase project `yucjcjquwpwkgowzthhn`. That project has no real users, and the owner chose it over a separate e2e project. `apps/mobile/scripts/e2e/seed.mjs` resets that user's data:

```bash
node apps/mobile/scripts/e2e/seed.mjs --reset --profile full    # or --profile empty
node apps/mobile/scripts/e2e/seed.mjs --query pending-proposals # counts, user, wallets, latest-transaction, debts, bills
```

- `--reset` creates the user with a confirmed email, or resets its password to `E2E_PASSWORD`. It then deletes every row that user owns in the synced tables, children first, writes the profile with a finished onboarding record (so a user the seed just made sees no guide), and prints the row counts before and after. A second run prints the same counts. It touches only the user whose `E2E_EMAIL` starts with `e2e`, and it exits 2 for any other address, before any request.
- `--profile empty` writes no rows, for the first-run screens. `--profile full` writes the canvas sample from `apps/mobile/scripts/e2e/fixtures.mjs`: four wallets (three MYR, Wise in USD) at the board balances, about 46 transactions with merchants and places, six budgets and a Groceries category, three bills with two months of payments, three debts, one auto-add rule, four merchant names, and four pending captures, one per source type. Every sample date moves by the days between Wed 14 Oct 2026 and today in Kuala Lumpur, so the relative days match the boards. Row ids derive from the user id, so a reseed writes the same ids.
- Maybank links `com.android.shell`, so `adb shell cmd notification post` acts as a Maybank alert.
- `--user onboard --reset --profile new` deletes the onboard user (`e2e-onboard-test-1@` on `E2E_EMAIL`'s domain, `E2E_PASSWORD`) with everything it owns and makes it again, so it signs in as a minutes-old account with no rows, no AI answer and no onboarding record, and gets the guide. `--user onboard --query onboarding` prints its stored steps. `run-flows.sh --seed onboard` does the reset and signs the flows in as that user.
- The capture log lives on the phone, in MMKV, so the seed cannot write it. Clear all in Debug tools or clearing the app's data empties it.
- `--query <name>` prints one read-only query as JSON. Every query reads only the e2e user's rows.
- `node --test "apps/mobile/scripts/e2e/*.test.mjs"` checks the date shift, the balances, the Review order, the merchant keys, the ids, and the guard, with no network. `pnpm --filter moni test` runs it.

## Maestro flows

Flows live in `apps/mobile/.maestro/flows/<area>/`. Each one starts with `subflows/launch.yaml`, which opens MoniCat E2E and signs in through `subflows/sign-in.yaml` when the sign-in page shows. `apps/mobile/.maestro/config.yaml` makes `maestro test .maestro` run `flows/**` and never `subflows/`. Tags pick flows:

- `smoke` marks the short v2 suite in `flows/smoke/`: launch, sign in, each tab root, the + chooser, a transaction, and the Review deck.
- Each flow has one seed tag. `seed-full` needs `--profile full`, `seed-empty` needs `--profile empty`, and `seed-any` passes on either.
- `needs-speech`, `needs-posted-alert`, `needs-ai`, `needs-scanner`, `perf`, and `needs-access-off` mark flows that need a person speaking, a posted bank alert, the real AI backend, the system photo picker, `perf.sh`, or notification access left off (`run-flows.sh` then turns it off instead of on). The picker shows no filenames and displays the phone's real gallery, so never add a screenshot while it is up.
- The unit tags, such as `h1` or `r1`, name the redesign program unit that wrote the flow.

`node scripts/codemods/maestro-flows.mjs --check` fails when a flow skips the launch subflow or its seed tag. `pnpm --filter moni lint:flow-ids` fails on an `id:` that no `tid()` call renders, and reads a `Segmented` option id from that control's `screen` and `name` props. Check a flow's syntax with `maestro check-syntax <flow.yaml>`.

Run a suite with `run-flows.sh`:

```bash
apps/mobile/scripts/device/run-flows.sh --tag smoke                       # the smoke suite on the full seed
apps/mobile/scripts/device/run-flows.sh --area budget --out /tmp/budget   # one area, screenshots copied to /tmp/budget
apps/mobile/scripts/device/run-flows.sh --seed empty --area home          # the seed-empty flows in one area
apps/mobile/scripts/device/run-flows.sh --sha <key> .maestro/flows/review/decide-all.yaml
```

- `run-flows.sh [--sha <key>] [--seed full|empty|onboard] [--out <dir>] [--tag <tag>]... [--area <area>]... [<flow or dir>...]` takes the device lock through `with-device.sh`, which runs `doctor.sh` and honours the hold file. It then installs the key with `install.sh` (the `HEAD` SHA by default), resets the seed with `seed.mjs --reset`, clears the app's data with `pm clear` and grants the permissions again, and pushes `apps/mobile/.maestro/fixtures/*.png` to `/sdcard/Pictures/moni-e2e/` for the Scan flows. Then it runs one `maestro test` with JUnit output and `E2E_EMAIL` and `E2E_PASSWORD` from `.env.e2e`.
- It keeps Maestro's driver apps on the phone with `install-driver.sh` and runs with `--no-reinstall-driver`. Maestro's default installs and removes them on every run, and each install needs the operator on this phone. `subflows/launch.yaml` passes `permissions: {}` to `launchApp`, because the default grant of every manifest permission takes about 18 s a launch and would undo a flow's revoke.
- With no flow, `--tag`, or `--area`, it runs every flow. It always leaves out the other seed's tag, and it leaves out the `needs-*` and `perf` tags unless you pass that tag with `--tag`.
- Each run writes `~/.local/share/moni-runs/<key>/<timestamp>/` with `seed.log`, `maestro.log`, `report.xml`, and `maestro/` (Maestro's commands JSON, `logs/`, and `takeScreenshot/` PNGs). `--out` also copies every PNG there. The last line is `<passed>/<total> flows passed, report <path>`, and the exit code is Maestro's. The run directory holds the e2e password in Maestro's command log, so do not paste it.
- It exits 2 on a bad argument, before it takes the lock, and 3 when `.env.e2e` has no `E2E_EMAIL` or `E2E_PASSWORD`. The lock's exit codes are `with-device.sh`'s.
- Another app's floating window (a video call in picture-in-picture) can sit over Moni during a run. `run-flows.sh` reads every pinned window's bounds from `dumpsys activity` at the start and end, blacks them out of every screenshot with `overlays.mjs` (so a call's camera never leaves the phone), and writes them to `overlays.txt`, which `screens-diff.mjs` leaves out of comparisons.
- `install-guards.sh` installs `adb` and `maestro` guards in `~/.local/bin` (first on PATH), so a bare call that would touch the phone outside a `with-device.sh` lane is refused instead of colliding with another lane.
- `parity.sh --base <ref> [--head <ref>] [<area>...]` proves a change leaves the app looking the same. It builds both commits on the boards' pinned clock in cached worktrees under `~/.cache/moni-parity/`, runs the areas with each build (a build and each area's screenshots are reused by any later run whose app, flows, packages and lockfile match), and compares every `takeScreenshot` by name with `screens-diff.mjs` (status bar ignored). It prints `parity same` or `parity CHANGED` and writes base-left, head-right PNGs of each change under `diff/`. `--affected` runs only the areas `scripts/verify/affected.mjs --base <ref> [--head <ref>]` names, and exits 0 with `parity skipped: no phone screen reached` when there are none. That script follows each changed file through every file that imports it at the head commit (relative paths, the `@/` alias, and `@repo/<pkg>` exports, by regex), maps what it reaches to areas with `apps/mobile/scripts/device/areas.json`, and says which areas render parity covers and which need pixels (a change to a file that draws, animates, or takes gestures). A layout counts only when it changed itself. `scripts/verify/affected.test.mjs` fails when a route file has no row in `areas.json`.
