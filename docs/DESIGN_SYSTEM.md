# MoniCat design language

The principles under every MoniCat screen, and the component kit that carries them. This file says why and which piece to use. The visuals live elsewhere:

- [`REDESIGN.md`](REDESIGN.md): which canvas board each screen follows, the rules every screen follows, and where the app differs from a board.
- [`redesign/tokens.md`](redesign/tokens.md): every measured value (colour, type, chrome, components, charts, motion, haptics, sounds).
- [`redesign/glossary.md`](redesign/glossary.md): the words to use and the banned words.
- [`.claude/skills/moni-taste/SKILL.md`](../.claude/skills/moni-taste/SKILL.md): the owner's taste, in the owner's words.

## Non-negotiable rules

1. **Private by default.** Personal finance data is intimate. Show where a proposed record came from, keep the evidence, and never imply a change is final before approval.
2. **The user stays in control.** AI proposes; a person approves, edits or says Not mine. The one exception is a routine alert (one that matches the user's own filed history or a Don't ask about similar rule, or an own-wallet transfer named without doubt): Moni adds it and says so in the Added automatically notification with Undo.
3. **One decision at a time.** Approval is focused, inspectable and reversible. Do not stack modal decisions or chain interruptions.
4. **Colour carries structure, never meaning alone.** Category colours are consistent memory aids, but a label, icon or amount always carries the meaning too.
5. **Native currencies, honestly.** Every wallet and transaction shows in its own currency. Headline totals count the main currency only and never invent a conversion.
6. **Calm, not sterile.** Generous space, clear type, one expressive moment per screen. Avoid generic fintech card soup.

## Product stance

- **Personality:** calm, capable, optimistic, quietly companionable. A well-organised desk with a little warmth, not a banking portal, a surveillance tool or a game. The cat, Moni, adds warmth at the edges; the app works without it.
- **Platform:** one Moni system on Expo React Native and Uniwind, with an iOS-quality hierarchy and Android-quality touch feedback. Respect Android's back and both platforms' sheet gestures. Do not imitate either platform superficially.
- **Voice:** concise, human, evidence-led. "This looks like a RM24.80 grocery purchase", not "Transaction successfully extracted". "Moni found this" is fine; needy, apologetic or overly familiar AI language is not.

MoniCat must not become a rainbow dashboard, a purple "AI finance" template, a glass interface where numbers lose contrast, a grid of floating cards with tiny metrics, a chat-first app that hides the money work, or a cold accounting tool.

## Hierarchy

- Each screen answers one question or offers one next action. One strong focal block per viewport.
- One clean content plane. A nested card layer needs a genuine containment reason.
- A title stands alone: no subtitles under titles, section headings, sheet headings or settings rows.
- The key content of every tab root sits above y 744 on a 390 × 844 phone.
- Dense lists may use compact rows, but never shrink body text below 12.
- Home stays useful with nothing to review: the review block shows only while captures wait.

## Evidence and approval

- A proposal is an inspectable financial artifact (the Review card), never a chat bubble or an opaque alert. Its screen-reader order is source, amount, fields, evidence, actions.
- Captures wait in one place, the Review deck. Scan a receipt and Say it approve on their own check page. Moni chat's captures settle on draft cards in the thread.
- Background notification captures never interrupt inside the app. On Android each posts one notification with Not mine and Approve that work without opening Moni; the lock screen hides the contents, and only the first alert after install is heads-up.
- Never show fake precision ("99.7% certainty").
- Processing shows what is happening: the reading viewfinder for a scan, the words lighting up for Say it, the thinking card in chat.

## Colour

Cream ground, Paper cards, Ink text and primary buttons (the Current+ palette; values in tokens.md § Colour).

- Blocks and pills wear pastels with Ink text in light and turn tonal (a dark tint with light text) in dark.
- A category or wallet bubble is its colour solid with an Ink glyph (`on-category`), in both themes, never a pale tint.
- Category colours come from the category row, never from a screen. Custom categories pick only from the curated icon and colour grids.
- Semantic colours state facts, not judgments: over budget is Coral plus "RM20.00 over"; owed to you and you owe always carry their words; pending review is Lilac or neutral, never error-like.
- If two categories share nearby hues, the icon tells them apart.
- Never hardcode a hex in a screen. Use the semantic utilities from `@repo/design` (see [Tokens in code](#tokens-in-code)).

## Brand and icons

- The mascot is Cat Pebble, called Moni in the app: a paper-white money-box cat hugging a gold coin, no tail and no sparkle, drawn only from the locked art in `@repo/brand`. On light pages the cat is Deep mint with Paper eyes, on dark pages Paper with Ink eyes. The app icon is the Paper cat on a Deep mint tile.
- One cat per screen at most, at the edges, not in the working middle: the loud empty states (Activity's No spending yet, No budgets yet, No debts yet, Nothing captured yet) and the done moments (All caught up and a paid-off debt celebrate; Nothing to review and Nobody owes anybody are happy). Quiet empties, Not found pages, errors and money owed keep a glyph or nothing. Each of its nine moods belongs to one moment.
- The cat is still by default, alive only in emotional moments, never moving on a screen showing balances, with no voice or speech bubble and no feature that needs it.
- The wordmark is "monicat" in Funnel Display Bold, lowercase, with an optional round i-dot. The cat never goes inside it.
- Generate every brand asset with `pnpm --filter moni brand:assets`. Never hand-draw or recolour the cat.
- Category icons are Phosphor Duotone everywhere, from `@repo/design`'s `categoryGlyphs` table. Every other icon (tabs, arrows, settings, wallet types) is Material Design.
- Icons support labels; they never replace the label on a finance-critical action. No robot icons for AI. Moni's mark is the one-colour cat (`MoniGlyph`). The one sparkle is the Suggested mark on a category tile (taste rule V5).

## Motion

- Let one swipe expand a drawer before scrolling its list, or return the list to the top before lowering the drawer.

- Motion shows cause and effect, keeps spatial orientation and answers touch. It never makes money feel frivolous.
- Bounce belongs to containers; anything that encodes money moves on the `value` spring. Every animation is interruptible.
- One expressive moment per screen. A number is never hidden or moving for more than about 200 ms.
- A haptic fires on the same frame as the visual, at most once per user action, and never as the only feedback. Pressing the + and choosing from it play none.
- **Reduce Motion:** slides and scales become short fades, waves and gradients freeze, nothing auto-advances because an animation finished, and every status change stays in text.
- A view gets a `layout` transition only on `LayoutView` (`apps/mobile/components/ui/layout-view.tsx`), which drops it under Reduce Motion; `lint:taste` fails a `layout=` anywhere else. Reanimated never mounts a layout transition's last frame, which under Reduce Motion is its only frame, so rows drew on top of each other. For the same reason, a view the keyboard moves (Moni chat's composer, its bill chips and the thread) takes no `entering` or `layout` animation.

## Light and dark

- Light and dark are siblings, not inversions. Category identity and semantic relationships hold in both.
- Dark uses the near-black `V2F-Dark` grounds, never grey. Blocks turn tonal; category bubbles stay solid with an Ink glyph; the ink role (`primary`) flips to cream.
- Lift muted text and dividers for readability instead of lowering every opacity.
- The theme follows the device until the user picks one. Profile's theme button flips light and dark, and the pick sticks until System is chosen in Appearance. A theme switch never changes the whole screen in one frame: the new theme opens as a circle from the tap (tokens.md § Motion).

## Accessibility

- Meet an accessible contrast target for all text, key icons and controls in both themes.
- Never encode money direction, category, review status or urgency with colour alone.
- Every gesture has a visible control alternative. Long press and swipes only repeat visible controls.
- Touch targets are at least 44 × 44 on iOS and 48 × 48 on Android. The visual can be smaller: `HeaderIconButton` and Activity's Select are 44 tall with a 2 `hitSlop`; the period capsules and Home's Net worth row slop up and down to 48.
- Font scaling reflows instead of clipping. `useNameLines` gives a name one more line once the font scale passes 1.1, and `HEADER_CONTROL_SCALE` caps a header control's text there so the title beside it is never cut.
- Announce processing completion and approval results. No fast blinking, aggressive looping, or automatic dismissal of decision-critical screens.
- Caps labels are uppercased in the string with `toUpperCase`, not `textTransform`, which on Android follows the phone's language (Turkish turns "Aiman" into "AİMAN").

## Component kit

Use a kit component before inventing a new one. [`apps/mobile/README.md`](../apps/mobile/README.md) § UI has the code mechanics.

| Need | Use | Rule |
| --- | --- | --- |
| Any text | `Text` (`apps/mobile/components/ui/text.tsx`) | `variant` sets family, size and line height from the type scale. Weight with `font-display-semibold` or `font-display-bold`, never `font-bold`. ESLint rejects React Native's `Text` in the app's screens and components. |
| A full-screen page | `Page` (`apps/mobile/components/ui/page.tsx`) | One header `kind`: `home`, `tabRoot`, `pushed`, `task` or `bare`. With `headerScrolls`, `PageScroll` carries the header so it scrolls away. |
| Anything pressable | `Press` (`apps/mobile/components/ui/press.tsx`) | The only press primitive for new controls. A fill draws only with a `rounded-*` class, `radius`, or inside `PressRows`; a row does not scale. `testID` is required. |
| A button | `Button` (`apps/mobile/components/ui/button.tsx`) | Variants `primary`, `secondary`, `tertiary`, `approve`, `destructive`; `compact` inside a card; `loading` with `loadingLabel`. |
| A header action | `HeaderIconButton` (`apps/mobile/components/ui/header-icon-button.tsx`), `HeaderMenu` (`apps/mobile/components/ui/header-menu.tsx`) | 44 circles. ⋯ only in a header. |
| A detail page's main actions | `PageActions` (`apps/mobile/components/ui/page.tsx`) | The bar pinned under the scroll. A state change swaps what it holds in place. |
| A list | `ListCard`, `ListSection` (`apps/mobile/components/ui/list-card.tsx`) | Paper card, no dividers; a caps label over it for sections. |
| A transaction | `TransactionRow` (`apps/mobile/components/ui/transaction-row.tsx`) | 66 tall, no chevron. `onHold` turns on `HoldMenu`. `TintBubble` draws its bubble. |
| A row that opens a page | `NavRow` (`apps/mobile/components/ui/nav-row.tsx`) | Trailing value, then chevron. |
| A pick from a fixed set | `PickerField` (`apps/mobile/components/ui/picker-field.tsx`) opening a sheet | The one field look. Its tiles share `FieldTile` with the transaction page, so wrapped values grow the row together. |
| Typed text on a form | `TextTile` (`apps/mobile/components/amount/text-tile.tsx`) | The capture field's shape, on every form. |
| An existing value | `InPlaceField`, `InPlaceGroup` (`apps/mobile/components/ui/in-place-field.tsx`) | One field open at a time. A save may return `{ undo }` for the saved toast. On a form with Save changes the value is a plain input where it stands, saved with the rest (`apps/mobile/components/wallets/wallet-edit-card.tsx`). |
| New money | `AmountPage` (`apps/mobile/components/amount/amount-page.tsx`) | The keypad page: Type it, Record a debt, a repayment, lending more, a new bill. No arithmetic and no currency switch; the wallet sets the currency. |
| Transaction filters | `FilterRow` | Activity and the map share the same row and picker sheets. |
| A filter or pick capsule | `Chip` (`apps/mobile/components/ui/chip.tsx`) | 36 tall with a 44 hit area. |
| A few fixed options | `Segmented` (`apps/mobile/components/ui/segmented.tsx`) | Sizes `default`, `medium`, `compact`. Every one glides under the finger. |
| A switch | `Toggle` (`apps/mobile/components/ui/toggle.tsx`) | The one 52 × 32 switch. |
| Search | `SearchField` (`apps/mobile/components/ui/search-field.tsx`) | The 52 Paper capsule; `compact` is 48. |
| Budget progress | `CardBudgetBar` (`apps/mobile/components/budget/total-card.tsx`), `BudgetRing` (`apps/mobile/components/budget/ring.tsx`) | The bar on a category's card; the ring only on By category rows. Labels come from `budgetNote` in `@repo/core`. |
| A status | `StatusText` (`apps/mobile/components/ui/status-text.tsx`), `StatusPill` (`apps/mobile/components/ui/status-pill.tsx`) | Status is text in its tone's colour. The pill is only the 20-tall meta pill (To review, Not mine), with no dot. |
| What happened and what happens next | `Banner` (`apps/mobile/components/ui/banner.tsx`), `SyncBanner` (`apps/mobile/components/providers/sync-banner.tsx`) | The capsule under the header. Offline wins over a sync error. Retry turns into a spinner while it runs, and the toast says how it went. |
| A short confirmation | `showToast` | One toast at a time, 4 s, with Undo. Never for a delete the store can't restore. |
| A confirmation or quick pick | `openSheet` | Bottom sheets only, never `Alert.alert`. A destructive confirm puts the safe action first. |
| An empty list or a missing page | `EmptyTile`, `NotFound` (`apps/mobile/components/ui/empty-tile.tsx`) | One icon or a cat `mood`, a title, one sentence, at most one action. |
| A failed first load | `LoadErrorTile` (`apps/mobile/components/providers/load-error-tile.tsx`) | Never a zero or an empty state in its place. |
| Loading | `Blank`, `Bone`, `BoneLine`, `blockId` (`apps/mobile/components/ui/skeleton.tsx`) | The loaded layout with its content blank, so nothing moves when data lands. Each data component has a blank twin (`TransactionRowBlank` and the like). |
| A list entrance | `RiseInGroup`, `RiseIn` (`apps/mobile/components/ui/rise-in.tsx`) | First load only. |
| A row leaving a list | `ListItemMotion` (`apps/mobile/components/ui/list-motion.tsx`) | The row fades, then the rest settle. |
| A card arriving after the first draw | `GrowIn` (`apps/mobile/components/ui/grow-in.tsx`) | Grows in on `sheet` and pushes what is under it down. |
| A layout transition | `LayoutView` (`apps/mobile/components/ui/layout-view.tsx`) | The only place `layout=` is allowed. |
| An app icon | `IconSymbol` (`apps/mobile/components/ui/icon-symbol.tsx`) | Material Design by default. |
| A category icon | `CategoryIcon` (`apps/mobile/components/categories/category-icon.tsx`) | Phosphor Duotone. |
| The cat | `Mascot`, `MoniGlyph` (`apps/mobile/components/brand/mascot.tsx`), `Wordmark` (`apps/mobile/components/brand/wordmark.tsx`) | One per screen. Nothing moves unless the caller asks. |

## Tokens in code

Token values live only in `@repo/design` (`packages/design/src`). `pnpm --filter @repo/design gen` writes them into `apps/mobile/global.css`, `apps/mobile/constants/theme-tokens.generated.ts` and the web's `packages/design/tokens.css`, and `lint:tokens` fails CI when any of them is stale. Use semantic names:

```text
bg-canvas / bg-card / bg-sand / bg-sand-light / bg-sheet
text-foreground / text-ink-2 / text-muted / text-on-pastel / text-on-category
border-hairline / bg-track / bg-tab-bar / text-inactive
text-deep-mint / text-over / bg-mint / bg-lilac / bg-mint-key / bg-block-lemon
rounded-card / rounded-tile / rounded-field / rounded-sheet / rounded-full
p-screen / gap-section / p-card / size-bubble / size-touch
font-display / font-display-semibold / font-display-bold
springs.press / value / control / sheet / throw, drag
```

Do not name a token after a one-off result (`purpleCard`, `greenButton2`).

## Design-review checklist

- Does the screen have one clear financial question or next action?
- Are important numbers readable at a normal phone size and at a large font scale?
- Is there more than one nested card layer? Remove one unless it is a genuine containment.
- Does it hold its hierarchy in both themes?
- Is the AI proposing and explaining rather than silently changing data?
- Is a proposal's source available without crowding the review screen?
- Are colours meaningful, consistent and backed by text, icon or amount?
- Does motion reduce to a calm alternative?
- Does every word follow the glossary, and every look follow the taste rules?
