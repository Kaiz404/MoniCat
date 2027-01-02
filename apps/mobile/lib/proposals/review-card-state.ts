import { projectedPosition } from '@repo/design';
import type { ReviewField, ReviewResult } from '@/lib/proposals/review-actions';

export type ReviewDecision = 'approve' | 'notMine';
export type EditField = 'name' | 'amount';

export type SwipeSide = 'right' | 'left';

export const DECISION_SIDE = {
  approve: 'right',
  notMine: 'left',
} as const satisfies Record<ReviewDecision, SwipeSide>;

export type SwipeRoom = Record<SwipeSide, number>;

export const OPEN_ROOM: SwipeRoom = { right: Infinity, left: Infinity };

export function swipeRoom(startX: number, screenWidth: number): SwipeRoom {
  'worklet';
  return { right: screenWidth - startX, left: startX };
}

/** A frame of the drag: the finger's sideways offset in px, against the card's width. */
type SwipeOffset = { dx: number; width: number; room: SwipeRoom };

/** The travel at release, with the velocity in px/s. */
type Swipe = {
  dx: number;
  dy: number;
  vx: number;
  vy: number;
  width: number;
  /** Approve needs a wallet; without one a right swipe asks for it instead. */
  canApprove: boolean;
};

export type SwipeSelection = { side: SwipeSide; engaged: boolean } | null;

export type SwipeIntent = ReviewDecision | 'needsWallet' | null;

/** A resting finger wobbles a few px, so no side is selected inside this. */
const SWIPE_LEAN_PX = 16;
/** Under the lean distance, so a finger resting on that edge can't turn a side on and off. */
const SWIPE_UNLEAN_PX = 8;
/** Share of the card an option takes to engage, when the finger has the room to go that far. */
export const SWIPE_ENGAGE_SHARE = 0.45;
/** Share of the room left to the screen's edge, so a finger starting near that edge still gets there. */
const SWIPE_ROOM_SHARE = 0.6;
/** A twitch beside the edge never engages. Under the 24 between card and edge, so it stays reachable. */
const SWIPE_ENGAGE_FLOOR_PX = 20;
/** An engaged option holds down to this share of its engage distance: 35% of the card at full distance. */
const SWIPE_RELEASE_RATIO = 7 / 9;
/** Wider than tremor: the narrowest the release band ever gets. */
const SWIPE_MIN_BAND_PX = 12;
/** Px/s. Under Shuffle's 1100 so a thumb flick counts. */
const FLING_MIN_SPEED = 800;
/** A fling still has to move the card, so a twitch during a tap never decides anything. */
const FLING_MIN_TRAVEL_SHARE = 0.12;

function travelToward(side: SwipeSide, dx: number): number {
  'worklet';
  return side === 'right' ? dx : -dx;
}

export function swipeEngageAt(side: SwipeSide, offset: SwipeOffset): number {
  'worklet';
  return Math.max(
    SWIPE_ENGAGE_FLOOR_PX,
    Math.min(offset.width * SWIPE_ENGAGE_SHARE, offset.room[side] * SWIPE_ROOM_SHARE),
  );
}

/**
 * Distance alone decides: velocity swings every frame and belongs to the release. Returns
 * `current` itself when nothing changed.
 */
export function nextSelection(current: SwipeSelection, offset: SwipeOffset): SwipeSelection {
  'worklet';
  const side: SwipeSide = offset.dx >= 0 ? 'right' : 'left';
  const travel = Math.abs(offset.dx);
  const leaning = current?.side === side;
  if (travel < (leaning ? SWIPE_UNLEAN_PX : SWIPE_LEAN_PX)) return null;

  const engageAt = swipeEngageAt(side, offset);
  const holding = leaning && current.engaged;
  const line = holding
    ? Math.min(engageAt * SWIPE_RELEASE_RATIO, engageAt - SWIPE_MIN_BAND_PX)
    : engageAt;
  const engaged = travel >= line;
  return leaning && current.engaged === engaged ? current : { side, engaged };
}

export function rubberband(overshoot: number, dimension: number): number {
  'worklet';
  const c = 0.55;
  return (overshoot * dimension * c) / (dimension + c * Math.abs(overshoot));
}

/**
 * How far the card has come toward an option: 0 at rest, 1 where Approve engages, -1 where Not mine
 * does. It moves with the card, so what it draws fades with the finger and never jumps.
 */
export function swipeLean(
  x: number,
  { width, room, canApprove }: { width: number; room: SwipeRoom; canApprove: boolean },
): number {
  'worklet';
  if (width <= 0) return 0;
  const side: SwipeSide = x >= 0 ? 'right' : 'left';
  const travel = swipeEngageAt(side, { dx: x, width, room });
  // With no wallet the card trails the finger, so it is less far along when the option engages.
  const engageX = side === 'right' && !canApprove ? rubberband(travel, width) : travel;
  return Math.min(1, Math.max(-1, x / engageX));
}

/** Grown by this much once letting go commits. */
const BADGE_ENGAGED_GROWTH = 0.12;
const BADGE_REST_SCALE = 0.6;
/** Below full, so engaging still has something to add. */
const BADGE_DRAG_OPACITY = 0.85;

/**
 * An option's badge, in a straight line with the card: it comes in, grows and shows by the same share
 * the card has gone. `leaving` is the last decision's badge, which fades where it stood.
 */
export function swipeBadge({ toward, leaving, engaged }: { toward: number; leaving: number; engaged: number }) {
  'worklet';
  const pull = Math.max(0, toward);
  const left = Math.max(0, leaving);
  // Under a quarter it slides back out, so a new drag during the fade picks it up without a jump.
  const travel = Math.max(pull, Math.min(1, left * 4));
  return {
    travel,
    opacity: Math.max(pull * (BADGE_DRAG_OPACITY + (1 - BADGE_DRAG_OPACITY) * engaged), left),
    scale: BADGE_REST_SCALE + (1 - BADGE_REST_SCALE) * travel + BADGE_ENGAGED_GROWTH * engaged,
  };
}

function intentOfSide(side: SwipeSide, canApprove: boolean): SwipeIntent {
  'worklet';
  if (side === 'left') return 'notMine';
  return canApprove ? 'approve' : 'needsWallet';
}

export function selectionIntent(selection: SwipeSelection, canApprove: boolean): SwipeIntent {
  'worklet';
  return selection?.engaged ? intentOfSide(selection.side, canApprove) : null;
}

/**
 * The engaged option commits unless a fling pulled against it. With nothing engaged, a fling that
 * lands more sideways than up or down commits the way it is thrown, on the projected position
 * x + 0.5·v, once it has moved the card.
 */
export function releaseIntent(selection: SwipeSelection, swipe: Swipe): SwipeIntent {
  'worklet';
  const { dx, dy, vx, vy, width, canApprove } = swipe;
  if (selection?.engaged) {
    return travelToward(selection.side, vx) <= -FLING_MIN_SPEED
      ? null
      : intentOfSide(selection.side, canApprove);
  }
  const landX = projectedPosition(dx, vx);
  if (Math.abs(landX) < Math.abs(projectedPosition(dy, vy))) return null;
  const side: SwipeSide = landX >= 0 ? 'right' : 'left';
  const thrown =
    travelToward(side, vx) >= FLING_MIN_SPEED &&
    travelToward(side, dx) >= width * FLING_MIN_TRAVEL_SHARE;
  return thrown ? intentOfSide(side, canApprove) : null;
}

export function releasedSelection(selection: SwipeSelection, intent: SwipeIntent): SwipeSelection {
  'worklet';
  if (intent === 'approve' || intent === 'notMine') {
    return { side: DECISION_SIDE[intent], engaged: true };
  }
  return selection ? { side: selection.side, engaged: false } : null;
}

/** A bank card stood upright (85.6 by 54 mm), the same whatever it holds (`RV-B`, map as in `RV-C`). */
const CARD_RATIO = 1.586;

export function cardHeightFor(width: number, room: number): number {
  return Math.max(0, Math.min(Math.round(width * CARD_RATIO), room));
}

/** The span of the map at its first zoom, in degrees: a few streets around the pin. */
export const MAP_DELTA = 0.006;

type CardParts = {
  place: boolean;
  longPlace?: boolean;
  evidence: boolean;
  pair: boolean;
  similar: boolean;
  /** A transfer has none. */
  merchant: boolean;
  ago?: boolean;
};

/** `headerHeight` is the band across the top: the map, or the No location header, 0 when that has no room. */
type CardFit = FooterFit & { merchant: boolean; headerHeight: number };

type FooterFit = { evidenceLines: number; similar: boolean };

/** Under this the map's pin is its dot alone. */
export const MAP_PIN_MIN = 72;
const MAP_MIN = 88;
const MAP_FLOOR = 48;
const NO_PLACE_MIN = 56;
const HEADER_MAX = 160;
const PLACE_LINE = 18;
/** About what one line of the source row holds on a narrow phone; a longer place wraps rather than being cut. */
const PLACE_LINE_CHARS = 34;

export function isLongPlace(line: string): boolean {
  return line.length > PLACE_LINE_CHARS;
}

const ROW = 48;
/** With the Merchant row there are four, so each is a little shorter. */
const ROW_OF_FOUR = 44;

export function rowHeight(merchant: boolean): number {
  return merchant ? ROW_OF_FOUR : ROW;
}

/** Fullest first. The evidence gives way first, and the similar toggle only after it. */
const CARD_FITS: FooterFit[] = [
  { evidenceLines: 2, similar: true },
  { evidenceLines: 1, similar: true },
  { evidenceLines: 0, similar: true },
  { evidenceLines: 0, similar: false },
];

/** Mirrors the Review card's layout in px at the phone's font scale. */
function heightNeeded(parts: CardParts, fit: FooterFit, fontScale: number, headerHeight: number, merchant = false): number {
  const gap = 12;
  const footerGap = 6;
  const padding = 36;
  const source = (38 + (parts.place ? PLACE_LINE : 0) + (parts.longPlace ? PLACE_LINE : 0) + (parts.ago ? 16 : 0)) * fontScale;
  const middle = 52 + 50 * fontScale;
  const rows = merchant ? 4 * ROW_OF_FOUR + 3 : 3 * ROW + 2;
  const header = headerHeight ? headerHeight + gap - padding / 2 : 0;
  const footer = [
    parts.evidence ? fit.evidenceLines * 18 * fontScale : 0,
    parts.pair ? 40 : 0,
    parts.similar && fit.similar ? 44 : 0,
  ].filter((part) => part > 0);
  const footerHeight = footer.length
    ? gap + footer.reduce((sum, part) => sum + part, 0) + (footer.length - 1) * footerGap
    : 0;
  return padding + source + gap + middle + gap + rows + header + footerHeight;
}

/**
 * The fullest fit that its height holds, so nothing is ever clipped. With no place the header is the
 * height the map would have, so taking a place off moves nothing, and it goes before the checkbox does.
 */
function fitWithoutMerchant(parts: CardParts, height: number, fontScale: number): Omit<CardFit, 'merchant'> {
  const fitUnder = (header: number) =>
    CARD_FITS.find((candidate) => heightNeeded(parts, candidate, fontScale, header) <= height) ??
    CARD_FITS[CARD_FITS.length - 1];
  const headerMin = parts.place ? MAP_MIN : NO_PLACE_MIN;
  const fit = fitUnder(headerMin);
  const spare = height - heightNeeded(parts, fit, fontScale, headerMin);
  if (parts.place) {
    return { ...fit, headerHeight: Math.min(HEADER_MAX, Math.max(MAP_FLOOR, MAP_MIN + spare)) };
  }
  const bare = fitUnder(0);
  if (spare < 0 || fit.similar !== bare.similar) return { ...bare, headerHeight: 0 };
  const asMap = NO_PLACE_MIN + spare - PLACE_LINE * fontScale;
  return { ...fit, headerHeight: Math.min(HEADER_MAX, Math.max(NO_PLACE_MIN, asMap)) };
}

/**
 * The Merchant row takes its room from the header and the evidence's second line, and never costs the
 * card the header, the evidence or the checkbox: the transaction's own page has the row too.
 */
export function cardFit(parts: CardParts, height: number, fontScale: number): CardFit {
  const bare = fitWithoutMerchant(parts, height, fontScale);
  if (!parts.merchant) return { ...bare, merchant: false };
  const headerMin = !bare.headerHeight ? 0 : parts.place ? MAP_FLOOR : NO_PLACE_MIN;
  const lines = bare.evidenceLines === 2 ? [2, 1] : [bare.evidenceLines];
  for (const evidenceLines of lines) {
    const fit = { evidenceLines, similar: bare.similar };
    const spare = height - heightNeeded(parts, fit, fontScale, headerMin, true);
    if (spare < 0) continue;
    const asMap = headerMin + spare - (parts.place ? 0 : PLACE_LINE * fontScale);
    return { ...fit, merchant: true, headerHeight: headerMin && Math.min(HEADER_MAX, Math.max(headerMin, asMap)) };
  }
  return { ...bare, merchant: false };
}

export type ReviewCardState =
  | { kind: 'idle' }
  | { kind: 'dragging' }
  | { kind: 'armedApprove' }
  | { kind: 'armedNotMine' }
  | { kind: 'editing'; field: EditField }
  | { kind: 'needsInput'; field: ReviewField }
  | { kind: 'saving'; decision: ReviewDecision }
  | { kind: 'error'; message: string };

export type ReviewCardEvent =
  | { type: 'drag'; intent: SwipeIntent }
  | { type: 'release'; intent: SwipeIntent }
  | { type: 'decide'; decision: ReviewDecision; canApprove: boolean }
  | { type: 'edit'; field: EditField }
  | { type: 'endEdit' }
  | { type: 'result'; result: ReviewResult }
  | { type: 'resolved' };

export const idle: ReviewCardState = { kind: 'idle' };

const ARMED = {
  approve: { kind: 'armedApprove' },
  notMine: { kind: 'armedNotMine' },
} as const satisfies Record<ReviewDecision, ReviewCardState>;

export function canDrag(state: ReviewCardState): boolean {
  return state.kind !== 'editing' && state.kind !== 'saving';
}

export function armedDecision(state: ReviewCardState): ReviewDecision | null {
  switch (state.kind) {
    case 'armedApprove':
      return 'approve';
    case 'armedNotMine':
      return 'notMine';
    default:
      return null;
  }
}

function decide(decision: ReviewDecision, canApprove: boolean): ReviewCardState {
  if (decision === 'approve' && !canApprove) return { kind: 'needsInput', field: 'wallet' };
  return { kind: 'saving', decision };
}

export function reviewCardReducer(
  state: ReviewCardState,
  event: ReviewCardEvent,
): ReviewCardState {
  switch (event.type) {
    case 'drag': {
      if (!canDrag(state)) return state;
      const { intent } = event;
      return intent === null || intent === 'needsWallet' ? { kind: 'dragging' } : ARMED[intent];
    }
    case 'release': {
      if (!canDrag(state)) return state;
      const { intent } = event;
      if (intent === null) return idle;
      if (intent === 'needsWallet') return { kind: 'needsInput', field: 'wallet' };
      return { kind: 'saving', decision: intent };
    }
    case 'decide':
      return canDrag(state) ? decide(event.decision, event.canApprove) : state;
    case 'edit':
      return state.kind === 'saving' ? state : { kind: 'editing', field: event.field };
    case 'endEdit':
      return state.kind === 'editing' ? idle : state;
    case 'result': {
      if (state.kind !== 'saving') return state;
      const { result } = event;
      if (result.status === 'done') return idle;
      if (result.status === 'needsInput') return { kind: 'needsInput', field: result.field };
      return { kind: 'error', message: result.message };
    }
    case 'resolved':
      return state.kind === 'needsInput' || state.kind === 'error' ? idle : state;
  }
}
