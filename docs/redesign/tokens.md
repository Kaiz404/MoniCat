# Redesign v2 tokens and component values

The measured values behind the canvas boards `V2F-Components`, `V2F-Bible`, `V2F-Nav` and the locked boards in [`../REDESIGN.md`](../REDESIGN.md). Units are px at 1x on a 390 × 844 phone (dp in React Native). Where the app keeps a value a board lacks or draws differently, this file says so. For any other disagreement the board wins; report it so this file is fixed.

The code holds the tokens in `@repo/design` (`packages/design/src`). `pnpm --filter @repo/design gen` writes them into `apps/mobile/global.css`, `apps/mobile/constants/theme-tokens.generated.ts` and the web's `packages/design/tokens.css`.

## Colour

The Current+ palette (canvas Colour explorations page and `V2F-Dark`): Cream & Capsule neutrals in light, sharp category colours worn solid on every category bubble, and a near-black dark. Light and dark values for every role are in `packages/design/src/colors.ts`.

| Role | Hex | Use |
| --- | --- | --- |
| Cream | #F6F2E9 | Screen ground (light grain, 6% multiply). Sheets. |
| Paper | #FFFDF8 | List cards, chart cards, icon bubbles on colour blocks. |
| Sand | #ECE5D6 | Chips, secondary buttons, tracks, pencil circle, the bubble of a row with no category (transfers). |
| Sand light | #EFE8DA | Press fill, inner dividers, today's chart band. |
| Shimmer | #F9F5EE | The soft band that crosses a loading block every 1.7 s, eased in and out; none under Reduce Motion. Dark #2F2C28. |
| Calendar outside | #FAF6EE, number #D3CBBB | The Budget calendar's tiles for days of the months before and after. |
| Hairline | #DDD5C5 | 1.5 borders, outline tiles, gridlines. |
| Dashed outline | #B9B0A0 | Dashed empty tiles (`border-strong`). |
| Ink | #17181A | Text, primary buttons, tab bar, AI cards, the glyph on every category bubble. |
| Ink 2 | #4A463E | Secondary text, progress fill. |
| Meta | #6B665C | Meta text (min 12, never lighter). |
| Inactive on ink | #A9A397 | Inactive tab labels, even-pace line. |
| Deep mint | #236B47 | Money in, links, positive deltas, budget line label. |
| Mint key | #8ECF9D | The + button, and the main action on a Lemon card (check-in's That's right, Bank alerts' Turn on, #236). It follows the Home theme. |
| Over text | #B23E35 | Over-budget and destructive text. |

Blocks keep their pastels and Ink text in light: Mint #A9DDB5 (Approve buttons), Lemon #F2DC72 (check-in, warning), Lilac #C9B6F0 (Review and AI, Moni glyph), Peach #F5BE98. Their secondary text is #6B5410 on Lemon, #3E3654 on Lilac and #174831 on Mint (`on-lemon`, `on-lilac`, `on-mint`). Soft fills for pills and states: attention #F8EDB8, pending #E4DAF6, primary-muted #D3EED9, destructive #F9D5D0. Secondary text on an Ink card is #A9A397 and #EFE8DA (`on-ink-meta`, `on-ink-body`). Moni's chat cards and bubbles use the `moni-card` roles: Ink with those secondaries in light; in dark the Raised #1D1B19 with Text #F6F3ED, Text 2 #CEC8BD and Meta #A39C90, a Sand #2D2A27 inset, a #F6F3ED main button and a Lilac #C9B7FF Moni glyph (#146).

Category colours (the chart set). A category bubble wears the category's colour solid, with an Ink Phosphor Duotone glyph whose second tone is Paper at 60%, in both themes (a 22 bubble takes a 14 glyph, a 24 takes 15). It is never a pale tint. The same colour draws the category's ring arc, bar and chart marks. Core set, light and dark:

| Category colour | Light | Dark |
| --- | --- | --- |
| Mint (Groceries) | #6FD08C | #59C97D |
| Lemon (Subscriptions) | #F7CF3A | #F0C42C |
| Lilac (Entertainment) | #A98CF5 | #987AFF |
| Peach (Shopping) | #FF9F66 | #F58D47 |
| Coral (Food, over-budget fill, a calendar day over pace) | #FF7F70 | #F5685A |
| Sky (Transport) | #62A8EE | #4CA4F5 |
| Aqua (Housing) | #4CC8BA | #30BEA6 |
| Pink (Health) | #EE8DB8 | #F07AB2 |
| Other | #CFC6B5 | #8C867B |

The stored catalogue is `customCategoryColors` in `packages/types/src/category.ts`, with the system presets and the `categories_color_catalog_check` constraint. Ink on every catalogue colour is at least 5.3:1. Each catalogue colour is a pastel sharpened by one rule: in HLS, lightness −0.10 (not below 0.55) and saturation × 1.25 + 0.08 (at most 0.95); a pastel with saturation under 0.15 stays as it is. Wallet colours follow the same rule. Category colours come from the category, never from a screen.

Dark (`V2F-Dark`, near black): Ground #0B0A09, Raised #1D1B19 (cards, 1.2:1 on ground), Fill #2D2A27 (Sand), Track #252320 (Sand light, tracks), Calendar outside #151412 (number #443F38), Sheet #151412 over a black 60% scrim (#278), Hairline #443F38 (1.6:1 on raised), Tab pill #242220, Text #F6F3ED, Text 2 #CEC8BD, Meta #A39C90, Inactive #A39C90, Contrast #F6F3ED (the ink role for primary buttons; pressed #DDD8CE; Moni's chat cards stay on Raised, never cream), On contrast #0B0A09, Money in #72DE97, Over #FF7366, Mint key #66D68A with a #0B2416 glyph. Blocks turn tonal instead of glowing: a dark tint with light text. Lilac #2D2452 (secondary #C9B7FF), Lemon #352B0C (secondary #F0CF5A), Mint #123422 (secondary #72DE97), Peach #3D2616; Mint pressed #1A4530; the soft fills follow (attention #352B0C, pending #2D2452, primary-muted #123422, destructive #3D1D19). Category bubbles stay solid with an Ink glyph. The onboarding guide bar is the one block that stays bright in dark: `guide` is Lemon in both themes (#F2DC72 light, #F0C42C dark) with Ink text (`on-guide`).

Brand (`XB-Brand9C`, Kit 1 and Kit 3 boards): Deep mint #236B47 icon tile, splash ground (both themes) and notification accent; Paper cat, Ink eyes, Lemon #F7CF3A coin, Peach #F5BE98 inner ears; i-dot Deep mint on light, #8ECF9D on dark. The art is `@repo/brand` (`packages/brand`). `pnpm --filter moni brand:assets` writes the components and assets (`apps/mobile/components/brand/`, `apps/mobile/assets/images/`).

## Type

- One family, **Funnel Display** (300–800), for display, numbers, body and labels. Its figures already align; add `tabular-nums` only where a fallback font might render.
- Scale: hero 64/64 700 (whole-ringgit hero), amount hero 52/54 700 (2-decimal hero), screen title 28/32 700, section title 22/26 700, card title 18/22 700, row title 16/22 600, body 15/21, meta 13/18, smallest 12/16 (caps labels 12/700 +0.04em). Tracking −0.02em from 18 up, −0.03em on the hero, 0 below 18. Nothing below 12.

## Shape, space, elevation

- Radii: capsule 9999 (buttons, chips, pills, bars, tab items), card 26, outline tile 22, inner element or field 16, sheet top 32.
- Screen sides 20, section gap 24, card padding 18, row padding 12 × 18, icon bubble 42, touch targets at least 44.
- No elevation on cards. Only the floating tab bar and sheets: `0 12 32 rgba(23,24,26,0.18)`.

## Page chrome

- Status-bar inset 48 on every full-screen page (use the real safe area in code). Header row 44 tall (y 48–92), sides 20; content from y 104.
- The header row scrolls away with the content on every scrolling page. The status-bar inset is padding above the header that scrolls with it, and the status bar takes the page's colour (`StatusBarScrim` in `apps/mobile/components/ui/page.tsx`), so content never runs behind the clock. On Home, today's summary and a wallet page it fades in once the field or band has scrolled away (#185). Pages that don't scroll (Moni chat, Review, the amount page) keep a fixed header.
- Tab root title 28/32 700. Home's header sits on the field instead: a 44 round profile button (`account-outline` 22, the field's text colour at 0.15 under it, no photo), the date (13) over the greeting (16/600), and the period dropdown trailing (§ Home field and hero).
- Pushed page: back is a 44 circle, 1.5 Hairline border, chevron-left 22 Ink; title 18/22 700 left-aligned; up to two trailing header buttons.
- Header icon button: 44 circle, 1.5 Hairline border, glyph 20 Ink; pressed Sand fill, scale 0.97.
- Pressed fills, one step darker (`V2F-Components` Buttons): Ink #2E2F33, Sand to Hairline, Mint #9AD3A8, Mint key #7DC48D (the +, `V2F-Nav`), destructive fill #F9D5D0 to #F3C3BC (text #8E2F28), Paper rows to Sand light. Dark values are the `*-pressed` roles in `colors.ts`.
- ⋯ only in a header, only when the screen has secondary actions. Never on rows or cards.

## Navigation

- Floating Ink pill: left 12, right 12, bottom 26, height 64, radius 32, five equal cells: Home (`home`), Activity (`receipt-text`), +, Budget (`chart-box`), Debts (`handshake-outline`). Active cream icon and label, inactive #A9A397, labels 11/600.
- Centre +: 60 Mint key circle in a 72 touch area, top 16 above the pill, no ring, never an active state. It stays a circle when pressed. It opens the + chooser sheet and rotates 45° into the sheet's ×.
- Pushed pages and Moni chat have no tab bar.

## Lists and rows

- Paper list card radius 26, no padding, no borders or dividers. Rows reach its edges and keep their own padding; the card clips them to its corners.
- Transaction row 66 tall: 42 category bubble (solid category colour, Ink glyph), title 16/600 one line, meta 13 Meta, amount 16/600. No chevron, no ⋯; the whole row opens the detail. Meta reads "Category, Wallet" in day-grouped lists, otherwise "Date, Wallet". Transfers read "Maybank → Touch 'n Go". A row Moni added carries a 16 Ink circle with a bolt on the bubble's corner, ringed 2 in Card. Pending: dashed bubble, "To review" pill (20 tall, 12/700) leading the meta, unsigned amount in Ink 2.
- Navigation row (settings, lists of places): trailing value 15 Ink 2, then chevron-right 20 Meta.
- Press: fill Sand light, scale 0.97 on the press spring, release on control. A row in a list card or menu does not scale, and its fill reaches the card's edges. A press with no corners and no row around it draws no fill.
- Hold: 500 ms, with a bloom (`bloom`) growing from the finger from 250 ms, the Confirm haptic, and the row lifting to 1.02. The menu is Paper, radius 22, 220 wide, items 44 tall: Edit category, Change wallet, Delete (Over text), plus Make it a bill and Select where they apply. No hint chip teaches it (taste rule C2).

## In-place edit (existing values on detail pages)

- Pencil: 32 Sand circle, `pencil-outline` 16, 8 after the value, 44 hit area. Tapping the value also edits.
- Field: Paper, 2 Ink border, radius 16. Amount 64 tall (sign and "RM" 28/700 Meta, digits 40/44 700). Name 52 tall, 18/600.
- Then cancel (44 Sand circle, close) and save (44 Ink circle, check). One field at a time; the rest of the page stays at full opacity; back or a tap outside cancels.
- Motion: value and field cross-fade (200 in, 160 out) while the height follows the `sheet` spring and the content below reflows. The field settles from scale 0.98; cancel and save slide 12 in from the trailing edge at 30 and 70 delays. Under Reduce Motion only the fades run.
- The phone's own keyboard (numeric for amounts). Never a custom keypad or a sheet holding one.
- Saved toast: Ink capsule at least 56 tall, check-circle Mint, text 14/19 cream, Undo button (Mint text, `on-ink-positive`). It lasts 4 s, with a 3 tall `on-ink-positive` bar along the bottom edge that runs out with the time left. The board's 5 s and missing bar are out of date.
- New money (a capture, a repayment, lending more, a new bill or debt) uses the full amount page, a keypad page that slides in from the right. A fixed set (category, wallet, date) uses a picker sheet.

## Sheets

- `sheet` surface: Cream in light, #151412 in dark (a step above the ground, so the sheet reads as a layer, #278). Top radius 32; the sheet colour carries on below its bottom edge, so the spring's overshoot never shows the page. Grabber 36 × 5 Hairline, title 22/26 700, a bare close glyph in a 44 touch area for pickers. Pinned action 56 tall, 20 from sides and bottom. A sheet drags down from its header, or from its body when the body's list is already at its top as the finger lands; a list never stretches past its top.
- Scrim (`scrim`): Ink at 32% (#17181A52) in light, black at 60% (#00000099) in dark, over the page **and the tab bar**. The web's overlays use `scrim-soft`: Ink at 18% in light, the same black at 60% in dark. Only the + (as ×) stays visible when the sheet came from the +.
- Pickers use the category grid: 52 search field, 3 columns, Paper tiles radius 22, 44 bubble, name 14/600, 4 bar, "RM100.00 left" or "RM20.00 over". A sheet that picks several, as Activity's filter does, is the same grid with a 20 checkbox at each tile's top right and no budget note, under the wallets sheet's Select all, Cancel and Apply.
- + chooser: "Add a transaction"; four Paper capsule rows 60 tall, no subtitles: Type it (Mint, `dialpad`), Scan a receipt (Peach, `line-scan`), Say it (Sky, `microphone`), Ask Moni (Ink bubble with the Paper cat at 32; the Deep mint cat on the dark theme's cream bubble). Choosing one dismisses the sheet and slides the page in from the right.

## Progress

- Bar: Sand track, Ink 2 fill of spent ÷ budget. Over budget: 100% Coral fill and "RM20.00 over" 700 Over text. Never past the track, no pace tick, no split fill. 8 tall in rows, 4 in picker tiles, 12 on the category page card. At 75% or more the label turns #6B5410.
- Budget ring (By category rows, `apps/mobile/components/budget/ring.tsx`; the web draws it at 36 with stroke 3): 44 box, stroke 4, Sand track, Ink 2 fill from 12 o'clock on `value`, the 32 category bubble inside. Under the name, 13/18: "RM100.20 left" in Meta, or in Attention from 75%. Over: full Coral ring and "RM20.00 over" in Over. The amount at the right is always the spend, in Ink. No budget: the bubble alone.
- Wallet card (Home strip, `XW-WalletCardStyle-Final`): 148 by 96, radius 22, the wallet's solid colour (by its colour's tint; dark uses the dark value) with two soft blobs, White at 42% top right and Black at 12% bottom right, drawn by the wallet's finish. Badge 26, radius 8, 12 in from the top left: Paper with an Ink glyph in light, near-black with a Cream glyph in dark (`primary-foreground` and `primary`), the wallet type's glyph at 16, or the linked app's icon. Name 14/18 600 and balance 18/22 700, both Ink in both themes (`on-category`). Cards sit 10 apart, 20 in from the page edges, snapping to a card's start. A currency divider is a 1.5 Hairline line 76 tall with 2 either side. The New wallet tile is 96 square, a 1.5 dashed Strong border, a 32 Sand circle with a plus and "New wallet" 13/16 600.
- Reorder (`XW-WalletCards-Reorder`): hold a card 500 ms (moving 8 first scrolls the strip). It lifts to 1.05 with the sheet shadow on `press`, and the others fade to 60% over 180 ms. It follows the finger 1:1; past a neighbour's middle the neighbour slides into the gap on `sheet`. Within 56 of the strip's edge the strip scrolls under it, faster towards the edge, up to one card a second, and stops at its currency's divider. The drop settles on `sheet`, the scale and shadow fade over 180 ms, and the order saves at once. On Wallets, Reorder (44, `swap-vertical`, Ink while on) gives each row a 44 handle (`drag`) that moves the row at once; the lifted row scales 1.02 on a Paper surface, radius 18. Rows are 66 tall, groups are the currency sections, and Done is pinned at the bottom.

## Charts

All inside a Paper card (radius 26, padding 14 18), plot 314 × 150, axis column 44 (labels right-aligned 12 Meta). Home's charts are in § Home field and hero and § Spent by category card; the Budget calendar has its own section.

- Gridlines: top and baseline solid 1.5 Hairline; middle dashed Sand light.
- Callout (one shape everywhere): Ink box radius 12, 100 × 38 at the top of the plot, date 12 over value 14/700 cream, dashed Ink guide to the point.
- **Tooltip only under a finger**, on every chart (the net worth chart, the wallet page chart, a Budget category's pace chart and Moni chat's charts, #112). At rest a chart shows only its marks, with no callout, guide, dot, scrub handle or highlighted bar. The tooltip appears the moment a finger lands (100 ms fade in), follows a sideways drag or appears after a 200 ms hold in any direction, and fades over 150 ms on release. A finger that heads up or down scrolls the page and hides it at once. The tooltip moves through every day, keeping the same amount across days with no transactions, and ticks on every day: strong on days with transactions, light on quiet ones. Ticks stay at least 45 ms apart, one per frame: a quiet day inside the gap is dropped, and a day with transactions is held and plays strong at the next slot. A screen reader steps only between those days and today.
- **Spent vs budget line** (a Budget category's page): Ink 3 line, the category colour at 0.22 (Ink at 0.1 with no colour) filled up to today; even pace #A9A397 dashed from 0 to the budget at month end; the budget as the top gridline with a Deep mint label and end dot; while scrubbed, a 14 Ink dot with a cream border and a 28 × 20 Ink scrub handle. The line wears the category colour (#177). No average a day.
- **Spending ring** (Budget's Month view, on Cream): box 284, centre line radius 124, stroke 34, round caps, 10 clear between neighbours, biggest first clockwise from 12 o'clock. Visible length (sweep plus caps) follows the share; the smallest keeps a 2° sweep; at most 8 arcs, the smallest folded into a last "Other" (`dots-horizontal`, Hairline; dark Inactive). Arcs wear the category's colour (dark: its dark value). Glyph 20 #17181A on the arc. Centre: digits 46/50 700 with symbol and cents 18 Meta, then "of RM1,800.00" 13 Meta, or "RM20.00 over" 13/700 Over, or "spent" with no budget. Selected: stroke +4, others 60%, centre fades in over 140 ms with the amount, name 15/600 and "31% of spending", Segment_Tick on change. The pick holds after the finger lifts, as on Home's rings. Empty: Sand circle and "RM0". First show sweeps from 12 o'clock on `value`, once a session; a month that keeps the order springs to new lengths, and one that reorders fades over 180 ms, as Reduce Motion does.
- **Net worth chart** (Wallets): the first day of the range on the left edge, today on the right. Range chips under the plot (1M, 7D, 30D, 90D, 1Y, All; compact Segmented, 36 tall), opening on 30D. A wallet with no history yet shortens the range rather than drawing a flat line before it existed. Total | By wallet toggle in the header. Total is the Ink 3 line with Sand fill. By wallet is one 3.5 line per wallet in the exact tint of its bubble on Wallets (dark: the dark tint), with a dash pattern for wallets sharing a tint and no key. Under a finger the callout reads the day's total and the guide carries one dot per wallet line. A view change cross-fades the lines over 180 ms while the axis springs to the new view's floor and ceiling. The axis does not start at 0; the accessibility label says so. Main-currency wallets only.
- **Wallet page chart**: the net worth chart's plot for one wallet, opening on 1M. Earlier and Later step the range back a window at a time (a calendar month on 1M) on the same zoom.
- **Range changes zoom** on both range charts: the x and y axes move to the new range together on the value spring, and a change mid-flight retargets the spring rather than restarting it. Nothing redraws or remounts. Each gridline and its label ride their value on the same spring, so zooming in pushes them apart. The y scale takes two steps of a nice unit (1, 2, 2.5 or 5 × 10ⁿ) that cover the line, the bottom on a multiple of the step or its nice half. New rows slide in from where they sit on the old scale as they fade in over 150 ms, old ones keep sliding as they fade out, and any row fades as it crosses the plot's top or bottom. Reduce Motion: jump, fade the marks in over 180 ms, and cross-fade the y rows in place. The scrub reads the live zoom, so it works mid-flight.
- **Dates on the x axis** slide with their day as the chart zooms; the new range's ticks fade in as the old ones fade out (`chartTicks` in `packages/core/src/glossary.ts`). Today stays bold at the right edge, and any tick within 52 of it hides. No tick marks the range start.
- No chart has a legend, key or gesture hint. No readout rows, no ‹ › buttons, no pace pills.
- Lines draw in once on first open (value spring); bars grow in a left-to-right wave; never on return or refresh.

| Range | Ticks at | Label |
| --- | --- | --- |
| 7D | every day | `Mon`, `Tue` … |
| 30D | every Monday | `5 Oct` |
| 1M | the 1st, 8th, 15th, 22nd, 29th | `1 Oct`, `8`, `15`, `22`, `29` |
| 90D | each month's 1st | `Sep`, `Oct` |
| 1Y | each quarter's 1st | `Apr`, `Jul`, `Oct`, `Jan 2026` |
| All | each 1 Jan, or the 1Y scheme under 13 months of data | `2025` |

## Home field and hero

Canvas `SX7-20` and `SX7-21`, with `HR2-A` for the rings.

- **Field colours** (`@repo/design` roles `field-top`, `field-bottom`, `on-field`, `on-field-2`, `field-grain-light`, `field-grain-dark`; the Other slice is `category-other`). A vertical linear gradient from y 0 to the edge + 40. Light: #2A724E at the top to #236444. Dark: #23553C to #1B4631 over the dark ground. On the field, light and dark: text #FFFDF8 and #F6F3ED, secondary #C4DFCF and #AEC4B5, ring tracks rgba(text, 0.11). The + keeps Mint key. These are the Mint theme's values; § Customisation lists the others.
- **Flat edge.** The field's bottom is a straight line at y E whose corners curve down 34 into the sides: `M0,0 L0,E+34 Q0,E 34,E L356,E Q390,E 390,E+34 L390,0 Z`. On `SX7-20`, E = 474 (22 under the wallet strip) and the sheet's first card starts at E + 18 = 492. The Cream ground shows under the field's curved corners.
- **Grain.** Two `feTurbulence` fractalNoise layers (numOctaves 2, stitched) in the field's own hue, in a group at opacity 0.5 clipped to the field: a light layer #9DBCAD (dark #9AAFA5) at baseFrequency 0.9, and a dark layer #133624 (dark #10271B) at 0.75, each through an alpha matrix of 3.2 × noise − 1.45 at layer opacity 0.34. Each layer shows at about 17% on the web. The phone's layers show at 13% (`PHONE_NOISE` in `apps/mobile/components/home/field-art.tsx`, inside the colour matrix, because Skia drops a paint's opacity under it), since a phone grain is about 3 physical pixels wide. It does not move.
- **Layout on `SX7-20`.** Header row at y 44, 44 tall. Hero 16 under it, 196 tall. Net worth and the wallet strip 24 under the hero, 128 tall.
- **Period dropdown.** 40-tall capsule, padding 0 12 0 16, fill rgba(text, 0.12) (0.22 while open), label 15/600 in the text colour, `caret-down` 16 in the secondary colour. The menu is Paper, radius 22, 200 wide, anchored right 20 under the header (top 96), shadow `0 16 40 rgba(11,36,24,0.28)`, rows 44 tall 15/500 Ink, the chosen row 700 with a check. Periods: Today, 7 days, 30 days, This month, 90 days, 1 year, All time. It opens on 30 days until the account picks another.
- **Rings.** Box 128 (148 when the gap to the legend is 18), 30 to the right column. One ring per category spent on, up to six; from seven categories the top five keep rings and the rest fold into Other (`category-other`), always last. Stroke by count: 16, 14.5, 12.5, 11, 9.5, 8 for one to six rings, 4 between rings edge to edge, the outermost 1 inside the box (148 box: one ring at radius 65; four at 67.5, 52.5, 37.5, 22.5; six at 69, 57, 45, 33, 21, 9). Every ring's track is drawn; nothing spent draws one track at 16. Ring 1 (outermost) is the biggest category. Each arc starts at 12 o'clock and runs clockwise for its share, round caps, in the category's colour. First show sweeps each arc in turn, 200 ms in, 120 ms apart. A change of period or count morphs radius, stroke and arc on `value`; a ring that leaves shrinks into the next one as its track fades.
- **Scrub, hold, clear** (#284): a finger on the rings picks the nearest ring (gaps included, 4 of reach past the innermost and outermost edges), and `chartStep` ticks on each new ring. The other arcs fade to 0.28 over 150 ms, and the side reads the ring's category and amount in place of Spent and the total. The pick holds after the lift. A tap on it again, the middle or the page, a scroll, a new period or blur clears it with a light `chartStep`. The Budget ring picks the same way (`useHeldPick`).
- **Amount and legend.** "Spent" 14/18 600 in the secondary colour. The amount 46 (38 from RM1,000; 30, 26 and 22 once the whole part runs past 7, 9 and 11 characters, so it stays on one line, #234) 700, tracking −0.035em, "RM" and the cents at 36% of that size, raised by 10%. The legend starts 12 below and always keeps room for 3 rows (88), so Spent and the amount sit in one place loading, empty or full (#273): at most 3 rows, 28 tall, a 22 solid category bubble, name 13/18 600 secondary, amount 15/20 700 text colour, high to low. The whole side (Spent, the amount and the list) is one button, with a `chevron-right` 16 in the secondary colour after Spent.
- **Wallets on the field.** Net worth row: "Net worth" 15/20 600 secondary, the total 17/22 700 text colour with a chevron; the strip 10 below it with § Progress's wallet card values.

## Customisation

Canvas page Customisation: `CU-C2` (C1 to C5, the drawer), `CU-Textures` (every background), `CU-Wallets` (finishes), `CU-EW` A (Edit wallet). The lists live in `packages/design/src/themes.ts`, and every shape, strength and motion in `packages/design/src/field-art/`.

- **Theme.** Eight: Mint (the default, the look of § Home field and hero), Moss, Graphite, Clay, Berry, Plum, Peach, Oat. A theme sets only the field roles (`field-top`, `field-bottom`, `on-field`, `on-field-2`, `field-grain-light`, `field-grain-dark`) and the accent key (`mint-key`, `on-mint-key`, `mint-key-pressed`), each in light and dark. Category colours, the Cream sheets and the cards never change. Another theme's key presses 12% towards its glyph colour. Peach and Oat are pale fields in light mode: their text is Ink, marks draw dark, and the status bar over them is dark.
- **Background.** Sixteen textures on Home's field (and today's summary, which shares it), drawn in the field's own tones. Still: Plain, Grain (the default), Linen, Contour, Reeded, Halftone, Burst, Rings, Mesh. Moving: Waves (lines drift a period every 16 s), Ripples (rings spread every 5 s), Leaves (sway), Lava (blobs drift and grow 18%), Aurora (beams sway and brighten), Shine (a light streak crosses in the first 45% of every 7 s), Stars (every third point twinkles). Strength per texture: 1 for Plain, Rings, Mesh, Lava, Aurora, Shine and Stars; 0.9 for Halftone; 0.8 for Reeded and Burst; 0.5 for Grain, Linen, Contour, Waves, Ripples and Leaves. Noise layers keep the phone's 13% scale. On a field wider than 390 a mark keeps its size, positions spread with the width, and stars grow in number with the area. A moving background holds its still pose under Reduce Motion and stops while Home is not in view (on the web, while the tab is hidden).
- **Finish.** Twelve, drawn over a wallet's own colour on its Home card, its wallet page band and the Edit wallet swatches: Soft (the default, two blobs), Plain, Glow (a light top-right corner deepening to the edge), Grain (fine Ink noise and a sheen), Stripes (pale 135° bands), Dots (an Ink grid fading from the top right), Waves (four swells on the bottom edge), Gingham (pale bands crossing, six squares across), Sunrise (a half sun at the bottom right with its rays), Contour (map lines), Shine (Soft with a light streak every 5 s), Holo (a slow iridescent drift in soft light). Stripes are 9 and Dots 11 on the 148 card, scaling with width, never under 8 and 10. Waves, Gingham, Sunrise and Contour are flat tiles in White at 30% or less and Ink at 10% or less, so the words on them stay at 4.5:1 on every colour. An unknown stored finish draws as Soft, and an edit that leaves the finish alone keeps it as stored. Shine and Holo hold still under Reduce Motion, run on the phone only while their screen has focus, and rest on the web while the tab is hidden.
- **One drawing spec.** The phone (Skia) and the web (SVG and CSS) only draw what `packages/design/src/field-art/` says, and a snapshot test keeps them together.
- **Appearance sheet** (`CU-C2`). The app's sheet (§ Sheets) with no scrim, over the real Home, so the page stays lit and changes as the user picks. In place of the title row, the Theme | Background segmented control (44), with the System | Light | Dark control. Theme is one side-scrolling row of 60 circles: the theme's field gradient over Card from 62% down, a dot of its key colour, the name 13/16 under it, the pick ringed in Ink 2.5 off with a 22 Ink check badge. Background is one side-scrolling row of all sixteen 60 tiles (radius 18) showing the texture in the current theme: still ones first, then moving ones, each moving tile with a 20 play badge. Each row's items are 70 wide, 14 apart, and the row opens scrolled so the pick shows. Both tabs share one height, so the sheet stays as short as its content, and they cross-fade in 180 ms. Done is the pinned capsule. Back, Done or a drag down puts it away.
- **Wallet card on the form** (`CU-EW` A). New wallet and Edit wallet open on the wallet's card at the page's width, 214 tall, radius 30, in its colour and finish, shadow `0 18px 40px rgba(23,24,26,0.18)`. It is the one place the name, type and icon show. Top left, a 44 icon, radius 14: the linked app's launcher icon, else the type glyph 22 on Paper. Beside it the name, 22/28 700, which edits in place (max 30, a 16 pencil at 55%, a 2 underline while typing that takes no space), and under it the type pill (26 tall, Paper at 45%, 13 600 and a chevron down) that opens the type sheet. Top right the currency, 13 700 at 70%: a lock on Edit, a chevron on New that opens the currency sheet. Bottom left the balance, 38/44 700, typed in place: on Edit it holds the balance now, with the name's pencil and underline, may go below zero and saves with Save changes; on New it is the starting balance (decimal pad). Text on the card is Ink, or `foreground` on Neutral (`walletInk`), except the type pill, which stays Ink.
- **Wallet colours.** Fourteen, all with Ink text: Mint, Lemon, Coral, Aqua, Lilac, Peach and Neutral, then Lime #B7D948 / #A6CF34 (light / dark), Sage #A5B592 / #97A983, Sky #62A8EE / #4CA4F5, Slate #94A9BD / #849CB3, Orchid #D681E0 / #CC6BDC, Pink #EE8DB8 / #F07AB2 and Caramel #C1915F / #B88452. The list is `WALLET_COLOURS` in `packages/core/src/read-model/wallet-list.ts`. An unknown stored colour draws in its wallet type's, and an edit that leaves the colour alone keeps it as stored.
- **Colour and Finish rows** (`CU-EW` A). Under the card, each under a caps label: Colour as two rows of seven, all in view, spread to the card's width (400 at most), Finish as one side-scrolling row that opens with the pick in view. Colour is 34 circles in 44 targets, each in the tint the card wears with it (Mint and Mint shade both wear Mint, Neutral wears Sand); Finish is 70 by 46 cards, radius 14, in the wallet's colour with their names 13. A new wallet starts Soft. The pick is ringed 2.5 in Ink.

## Spent by category card

Canvas `SX7-31` and `SX7-40` to `SX7-56`.

- Section title **Spent by category** above the Paper card (radius 26), as Recent's, with the period picker on its right: a 34-tall Sand capsule, padding 0 10 0 14, label 14/600 Ink, `caret-down` 14 Ink 2. Its menu is the period dropdown's, anchored right 18, top 56, with a 1 Hairline ring and the same seven periods. Default 7 days.
- Plot 314 wide, 150 tall plus 4. Two 1-wide Hairline gridlines, at RM0 and at a nice value (10, 20, 50, 100, 200, 500 and up, the largest under the top), labelled 12 Meta in whole ringgit; the axis column is as wide as its longest label + 8. The top of the scale is the larger of the biggest bar and that gridline, × 1.08.
- Bars: one per bucket, centred in an equal slot, width min(26, 62% of the slot), top corners radius min(8, half the width). Segments stack the period's categories in one order, the biggest period total at the bottom, 1.5 apart (none under 2.5 tall). A bar with more than six categories shows the top five and Other. An empty bucket is a 4-tall Sand light stub (radius 2); a bucket still to come is that stub at 60%.
- Break: when the biggest bar is over 3 × the next, the scale tops out at 1.5 × the next, the big bar runs to the plot's top (24 down), two Paper slashes (2.5 wide) cross it 16 below its top, and its amount sits above it, 12/700 whole ringgit.
- Axis labels 12 Meta (11 when every fourth is labelled, on 90 days), the current bucket 700 Ink while nothing is picked. 1 year and All time by month use month initials. Today labels every other block, counted from the current one, by its start ("12 pm").
- Picked bar: the other bars at 28% opacity (dark: one neutral, rgba(text, 0.16), with no category colours). Its axis label becomes a 20-tall Ink capsule (radius 10) with 12/700 Paper text naming the full span, and labels it would touch hide.
- Drag: the app's chart scrub (6 sideways or a 200 ms hold), `chartStep` once a bar; a tap plays `scrubStep`. The breakdown keeps the whole period's row count as its least height, so the card never changes size as the pick moves; its rows settle over 180 ms.
- Breakdown under the chart, 10 below: a head row over a 1 Hairline line, 32 tall, the period name or the picked bucket 15/700 left, its total 15/700 right, and a 28 Sand circle with `x` 14 while a bar is picked. Period names: Today, Last 7 days, Last 30 days, `<Month> so far`, Last 13 weeks, Last 12 months, All time. Rows 34 tall: 24 solid category bubble, name 14/600 Ink, share 13/600 Meta in a 40 column ("<1%" under 0.5%), amount 15/700 Ink. Up to 6 rows; past that the top 5 and **Other, N more** with `caret-down` 14 Ink 2, which opens in place and ends in **Show less** (14/600 Ink 2). A bucket with nothing reads "Nothing spent" (14 Meta, 40 tall).

| Period | Bars |
| --- | --- |
| Today | eight three-hour blocks from midnight on the local clock; blocks to come are stubs. Capsule "6-9 pm", head "Today, 6-9 pm" |
| 7 days | each day, today last |
| 30 days, This month | each calendar week, Monday to Sunday, clipped to the period; the current week is so far, This month's weeks to come are stubs |
| 90 days | 13 weeks |
| 1 year | 12 months, the current one so far |
| All time | each month under 12 months of history, from the month the user joined; else each year |

## Budget calendar

Canvas `SX7-111`.

- Paper card, radius 26, padding 16. Head row 30 tall: the month in caps label style left, the month's total 13/700 Ink right; the grid 12 below.
- Weekday row M T W T F S S, 11/600 Meta, Monday first, 22 tall. Six rows of seven square tiles, 42 with 4 gutters (columns sized to the card's 318 inner width), radius 11.
- Tile: Sand light #EFE8DA ground; the day's categories stack from the bottom, the biggest first, 1 Paper between bands, filling min(spent, 2 × pace) ÷ (2 × pace) of the tile. Daily pace is the month's budget over its days; with no budget, the average spend a day over the 30 days ending on the last counted day; with neither, the month's biggest day fills the tile and no pill turns Coral (`calendarPace`, `budgetCalendar` in `@repo/core`). Past twice the pace, two short Paper slashes (2 wide, round) cross the top right corner.
- Day number at (7, 15) from the tile's top left, 11 px, tabular: Ink 600; the picked day 700; today Deep mint 700; days to come Meta 500 on a Paper tile with a 1.25 Sand light border. Days of the months before and after: `calendar-outside` tiles, numbers `on-calendar-outside` 500.
- Amount pill on every day with spending: Paper capsule 15 tall, radius 7.5, 7 + 6.4 per character wide, its foot 5 above the tile's foot; text 10/700 tabular, whole ringgit, `1.2k` from 1,000; Ink, or Coral #FF7F70 when the day is over the pace.
- Nothing spent: an 18 disc `primary-muted` centred 13 above the foot with a Deep mint `check` 12. Bill due: an 18 bubble in its category's colour at the same spot with an Ink glyph 11.
- Selected day: a 2.5 Ink outline inside the tile's edge.
- Picked day below the card: a 44 head, the date and total 20/26 700, then one 13 Ink 2 line ("5 payments, RM330.70 over RM110.00 a day", "Nothing spent", or "Due" for a bill to come); 10 below, the app's list card and transaction rows (radius 26, rows 66) with up to three payments, biggest first, then **All 5 on Wed 11 Nov** (48 tall, 15/700 Deep mint, `caret-right` 14).
- The board draws Deep mint as #1F6B43; build with the token #236B47.

## Budget category page and Wallets

Canvas `SX8-*` (#177).

- **Category page.** The payments page's total card below, without the change line, with the budget 16 under the amount: a 12 bar (track the text colour at 16%, fill the text colour), the left words 15/20 700 against the days left 15/20, then 44 buttons sharing the width 8 apart, Set a budget filled in the text colour and the others at 16% of it. Over budget the bar and its words sit on a Paper panel, radius the field's, padding 12, in both themes: light Coral fill, light Over text. Editing changes only the bottom row: the button becomes a field in the card's text colour (52 tall, 2 border, 16% fill, "Budget RM" 15/20 600, digits 24/30 700) with cancel and save beside it. The card, amount and bar stay put, and the bar follows the typed amount. The Paper panel shows only when the saved budget is over, so typing never moves the row.
- **Payments page total** (`/budget/spending`). A radius 26 card, padding 18, in the category's solid colour with Ink text in both themes: amount 40/44 700, the month and payment count 15/20 600, the change 13/18, and a bare 76 duotone glyph at the right. Sand with the theme's text for a day or no category.
- **Wallet page band.** The wallet's tint token with the card's finish (§ Customisation) stretched over it, the flat edge of § Home field and hero 22 under the hero, the month card 18 below. On the band the header's buttons fill with Paper and the title is Ink (`on-category`) in both themes. The hero's name, type line and balance are Ink too, except on a Neutral wallet (`sand`, dark in dark mode), where they take the theme's `foreground` (`walletInk`, phone and web). Balance 40 digits, symbol and cents at 40% raised 4; a 40 Paper pencil for the correction. The month card's balance line is the wallet colour 30% towards Ink, its fill the colour at 16%; In, Out and Moved as three figures.
- **Wallets.** Rows with type and alerts lines, each bubble the wallet's bright card colour with an Ink glyph. Reorder is a 44 Paper capsule with its label, Ink while on. A New wallet row ends each list. "Never added to your ringgit." sits under another currency.

## Approvals (Review card)

- Paper card radius 26, a bank card stood upright: height 1.586 × width, clamped to the deck (`cardHeightFor` in `apps/mobile/lib/proposals/review-card-state.ts`). A still map of the capture's spot runs across its top edge, 48 to 160 tall, taking the spare height; touches that start on the map pan it instead of the deck.
- Inside: the source row (36 installed app icon on a notification capture, the bell as fallback; "Maybank alert", the time with how long ago for an older capture, "Usual for you" in Approved colour, 13/700, no pill), the place line when there is one (to the card's edge, up to 2 lines), the payment's name and amount each with a pencil (in place), one rounded group of rows (label left, 28 bubble, name and chevron right; Merchant, Type, Category, Wallet, each 44, or Type, Wallet, Moves to on a transfer, each 48; a picker sheet each, a Lemon capsule when empty), the evidence line, the pair control, and the "Don't ask about similar" toggle button (a 44 Sand pill as wide as its content, at the left of the card, with the 24 bolt mark and label 14/600; the mark is filled Ink when on and a Hairline ring when off; never an Ink fill, which would read as the main action), on until the user unticks it. Merchant one line, amount auto-fits, evidence up to 2 lines. When the height runs short the evidence gives way first, then the toggle button; the rows and the pair control never do (`cardFit`). No AI reasoning line and no budget pill.
- The card sits centred below the header, keeping 60 at the bottom for Recently reviewed. Swipe right Approve (Confirm), left Not mine (Reject), with no buttons. Up and down decide nothing; the card gives only a rubber-banded inch that way. A screen reader gets the two as actions on the source row, Approve reading "Pick wallet" with no wallet. Nothing marks the two sides at rest.
- Under the top card, the next card with its real content at scale 0.96, mounted before the top card moves and kept as the same mounted card once on top. It stays at opacity 0 until the top card has moved 8% of the way to 45% of the card width, and grows to 1 as the top card leaves.
- Swipe selection, on finger distance alone while held: a side leans past 16 and lets go under 8. Its option engages at the finger travel `max(20, min(45% of the card width, 60% of the room from the touch to that screen edge))` (Toggle_On, once), so a finger starting near an edge still reaches it. It holds down to `min(7/9 of that, that − 12)` (Toggle_Off). The other side takes over once the finger crosses back past the centre.
- A swipe badge (after Bumble's) says what letting go does: an 88 circle with a 44 icon, over the card and centred on it, upright while the card tilts. A Mint check comes in from the right edge (a Lemon wallet with no wallet), a primary cross from the left. It follows the card in a straight line (`swipeLean`, `swipeBadge`), from 0 at rest to 1 where the option engages: from off screen to 40 inside the edge, scale 0.6 to 1, opacity 0 to 0.85. Engaging takes 160 ms to make it solid and 0.12 larger. After a decision it fades where it stands over 220 ms, over the next card. The card lifts its shadow while held and draws no ring.
- Release: the engaged option commits, unless flung back at 800/s or more. With nothing engaged, a fling at 800/s or more commits the way x + 0.5·v points, once it has moved the card 12% and lands more sideways than up or down.
- Undo: the card slides back on `sheet` from where it left, right for Approve, left for Not mine; the card it covers settles from 1 to 0.96 under it. Same payment and Reduce Motion fade in over 180 ms. The card comes back whole, its map and place included.

## Motion

Springs (mass 1), in `packages/design/src/motion.ts`:

| Token | Use | stiffness / damping | Overshoot |
| --- | --- | --- | --- |
| press | press squish, colour, digit roll | 1600 / 80 | 0 |
| value | lines, bars, rings, anything encoding money | 700 / 47.6 | ~0.1% |
| control | segmented pill, tab pill, + morph | 800 / 33.9 | ~9% |
| sheet | sheets, cards expanding in place | 380 / 31.2 | ~1.4% |
| throw | snap-back after a fling | 157.9 / 17.6 | ~4.5% |
| drag | finger-tracked | 1:1, no spring | none |

- Bounce belongs to containers, never values. Every animation is interruptible. Sheets decide flings on projected position (x + 0.5·v), threshold 40%; the Review deck has its own rule under Approvals.
- One expressive moment per screen. Nothing loops on screens showing balances.
- A number is never hidden or moving for more than ~200 ms; no digit roll on first paint.
- Lists: the first 6 rows rise 8 and fade in, 30 ms apart, on first load only. A row is drawn at rest 600 ms after its entrance starts, whether or not the animation ran; under Reduce Motion it is there at once.
- Reduce Motion: slides and scales become 150–200 ms fades, no bounce, 1:1 tracking kept.
- Scan read (#123): when Moni finishes reading, the receipt flies from the reading viewfinder into the check page's photo header on `sheet` (box and position together, ~450 ms), the fields fade in from 200 ms over 280 ms, and the landed receipt fades into the header photo over 150 ms. Reduce Motion: no flight, the check page fades in over 180 ms.
- Theme reveal: Profile's 44 theme button (moon in light, sun in dark) flips light and dark and opens the new theme as a circle from the finger, over a still of the old one, until it covers the farthest corner. 650 ms on an ease-in (0.5, 0, 0.75, 0). The status bar keeps the old icons until it ends. One reveal at a time; a tap during one recolours under it. Animations off: the still fades in 180 ms. iOS switches at once. Duration and curve live in `apps/mobile/lib/theme/reveal.ts`, so tuning them needs no native rebuild.

## Haptics (expo-haptics; Android constant, iOS equivalent)

| Moment | Android | iOS |
| --- | --- | --- |
| Keypad digit | Keyboard_Tap | none |
| Approve | Confirm | success notification |
| Not mine | Reject | light impact |
| Swipe crosses the commit threshold | Toggle_On / Toggle_Off | light impact |
| Chart tooltip lands, or passes a day with transactions | Segment_Tick | selection |
| Chart tooltip passes a quiet day | Segment_Frequent_Tick | selection |
| Toggle | Toggle_On / Toggle_Off | selection |
| Row hold commits | Confirm | medium impact |
| Segmented pill picked up for a glide | Drag_Start | light impact |
| Glided pill reaches an option | Segment_Tick | selection |
| Glided pill lands | Gesture_End | light impact |
| Wallet card or row lifted to reorder | Confirm | medium impact |
| Lifted wallet passes a neighbour | Segment_Tick | selection |
| Lifted wallet dropped | Gesture_End | light impact |
| Celebration lands (All caught up, a debt paid off) | Confirm | success notification |

At most one haptic per user action; a glide is one action with a tick per option it crosses, like a picker. expo-haptics has no Gesture_Threshold constants.

## Sounds (expo-audio; phone only)

| Moment | Sound |
| --- | --- |
| Review swipe commits | `pop`: 900 to 260 Hz drop, 90 ms |
| All caught up | `chime`: C6 then E6 70 ms later, soft |
| A debt paid off on its page | `milestone`: C6 E6 G6 C7 rising 80 ms apart, brighter partials |

The files in `apps/mobile/assets/sounds/` come from `apps/mobile/scripts/sounds/make-sounds.py` (22.05 kHz mono WAV). Profile › App › Sounds turns them off. Android stays quiet on vibrate or silent, iOS on the silent switch, and they mix with the user's music.
