# Engagement direction

The owner's decisions on what makes MoniCat more than tracking: a daily habit, the cat, onboarding, the paywall. Each one is the owner's call. Build to them and do not reopen them without the owner.

Research behind it: [`../research/competitor-reviews-2026-10.md`](../research/competitor-reviews-2026-10.md), [`../research/monetisation-2026-11.md`](../research/monetisation-2026-11.md), [`../research/onboarding-finance-2026-11.md`](../research/onboarding-finance-2026-11.md), [`../research/onboarding-premium-ai-2026-11.md`](../research/onboarding-premium-ai-2026-11.md).

## Who and why

- Hero user: 20 to 32, money scattered across banks, e-wallets and cards, wants to see it all in one place.
- Promise: **"See where you spend."** Clarity first, progress second (spent less than last month, kept a budget).
- Tracking first, budgeting second. The insight does the persuading; the user calibrates themselves.
- Tone: overspending is flagged with facts, never scolded. Spending has real reasons (medical, gifts, celebrations). No special-transaction tag: categories and their monthly budgets carry that.
- References: Duolingo for liveliness, micro-animation, personality and milestone celebrations; Bumble for card-swipe dopamine; Opal for showing concrete value before a paywall.

## Core loop

- **Daily habit.** One evening notification at the user's chosen time opens **today's summary** (`/summary`, boards OB-C3 and OB-C4): the rings, Moni and the chain. Linked users clear what Moni caught in Review. Users who enter spending by hand get the same notification asking what to add, with one-tap guesses from their patterns ("Lunch, about RM12.00, like most weekdays?"); on Android it takes a typed reply that becomes a capture. Home has no button for it.
- **Rhythm.** The user picks every day (the default), every 2 to 3 days, or weekly, and the reminder time, on Profile's Evening summary row. The chain is the days in a row the user reviewed, logged or opened the summary on rhythm. Every 2 to 3 days reminds on day 2 and keeps the chain through day 3. One missed day a month pauses the chain instead of breaking it.
- **Win-back** (OB-C1, OB-C2, OB-C5). At most one notification a day: the evening nudge; "Moni saved your chain" one day past the rhythm; a sleepy Moni at +3 ("3 days to catch up, about 4 minutes"); a fresh start at +7 (catch up on the last 2 days, older days stay untracked, the chain restarts); stop at +14 and show the fresh-start card on Home once. Nothing is sent between the steps. Moni's mood follows the chain and is happy or neutral, never sad or blaming.
- **Hero on Home.** Concentric category rings for a period (30 days until the user picks another), with the amount and a legend sorted high to low beside them; `../REDESIGN.md` § Home has the rules. No "left for today": it implies a daily limit. One main chart per page. Budgets stay monthly and per category; nothing budgets per day.
- **Celebrations** crowd the first two weeks: first transaction, first summary, 3 days in a row, first week, "Moni knows your usual day", first budget kept for a week, first full month. Finding a feature is celebrated too.

## Moni the cat

- The mascot is called **Moni** in the app. No voice and no speech bubbles. It decorates, reacts, and is the face of the AI assistant. The app works without it.
- It is a procedural rig in code: ears, eyes, paws and coin as separate parts from `@repo/brand`'s art, animated with Reanimated. No Rive or Lottie. On the phone it is `<Mascot mood alive act interactive />` (`../../apps/mobile/README.md` § Brand). It is still unless a screen opts in: the chat's blank slate (alive, eyes follow the finger), its history's empty state (sleeps), and All caught up (tosses its coin). On the web, `Cat` takes `alive` and `hop`. Reduce Motion stills it.
- Sound: a chime on All caught up, a brighter milestone sound when a debt is paid off on its page, a pop on every Review swipe. Profile › App › Sounds turns them off (`preferences.sounds_on`). Android plays only while the ringer is on; iOS follows the silent switch. Phone only. Haptics on every celebration and swipe.

## Onboarding

The guided real app, canvas Onboarding page Round 5 (OB5-01 to OB5-19, #156). Older rounds are not approved.

- Welcome is the one way in (#262): Continue with Google as the one pill, Continue with email under it as plain text, and the Terms line under both. Email asks the address first and Moni decides between the password and a new account's name and password. No birth month. MoniCat is for 13 and over: the Play target audience is 13+, the Terms say so, and sign-up shows no age wording. The age rules by country are in [`../research/age-rules-2026-12.md`](../research/age-rules-2026-12.md).
- The real Home with labels on each empty spot saying what it is for ("Your bank", "What you buy shows here"), and the next thing to tap glows. A Lemon guide bar above the tab bar names the step with a step ring; Moni sits on it and doesn't speak. No example data anywhere. While guided, Home shows only the hero, the wallets, the Ask box, and Recent once it has a row.
- Steps: make a wallet (the real form trimmed to name, balance now, colour and finish; type and currency prefilled and shown), add what you bought last (the real + sheet, Say it or Scan, Check and approve), alerts from the wallet's own page and the Android switch, an optional battery step (OB5-12b, OB5-12c: "Catch every alert", Open settings or Not now), then one stop each at Activity, Budget, Debts and Ask Moni with Next. With alerts skipped the battery step is skipped too.
- Live capture locks after one success: Say it or Scan approves straight back to Home. A failure can be retried. The Android settings pages show no guide bar, since Moni can't draw over them, so the sheet before each says what to pick.
- Three moments take the bar with a celebrating cat, from the user's own data: the first entry ("That's your first one", as the hero's ring fills) and the first payment Moni catches from a bank alert ("Caught from MAE", with See it), which hold the bar until the next touch; and the end ("You're all set"), for a few seconds. Home's lower blocks fade in after the end.
- No wow screen and no example month: those belong in marketing. No AI line: AI comes with the account (#263).
- Bank alerts are set up before the paywall. Then the paywall as a sheet over Home (not built yet, #165), then Home without the guide.
- The reminder ask is Moni's sheet "Remind you at 9:00 pm?" with "Moni sends today's spending at this time.", Yes or Not now, and Android's notification prompt only on Yes. It shows once per account from 5 pm, from the second open or return with the guide off (never straight after the finish or a sign-in), for an account that has logged something, with no other sheet up. Nothing else asks for the notification permission on its own, except a bill reminder when it is turned on.
- The steps are computed by `guideAt` and the bar's words, button and glow per step and screen by `guideBar`, both in `@repo/core`, which the web's guide reads too.

## Money

- **Hard paywall**, everything unlocked for payers. Yearly with a 1-month trial (preselected), monthly with a 14-day trial. Play cannot bill every two weeks.
- The paywall is three screens: proof (the user's first day in the rings), trust (Moni with a bell, "We'll remind you 2 days before. No payment due now."), plans (a timeline with real dates for today, the reminder and the charge, an auto-renew tick box, Restore purchase and Sign out). No skip. The trial button is a plain tap.
- A day-12 reminder recaps what Moni did during the trial.
- After a trial or subscription ends: read-only. History and CSV export stay reachable, with a "Pick up where you left off" offer and a 3-day grace period after a failed payment.
- RevenueCat over Play Billing, Stripe later for the web. The plan ladder (prices, regions, offers) gets its own session.
- The paywall arrives in an update during the Play closed test, before applying for production, with testers granted free access ([`../research/monetisation-2026-11.md`](../research/monetisation-2026-11.md)).

## Backlog

Savings goals and funds; shared and couple budgets; a private monthly recap story (never prompts sharing); social.
