import {
  armedDecision,
  cardFit,
  isLongPlace,
  cardHeightFor,
  idle,
  nextSelection,
  OPEN_ROOM,
  releasedSelection,
  releaseIntent,
  reviewCardReducer,
  rubberband,
  selectionIntent,
  swipeEngageAt,
  swipeBadge,
  swipeLean,
  swipeRoom,
  type ReviewCardEvent,
  type ReviewCardState,
  type SwipeIntent,
  type SwipeSelection,
} from '../review-card-state';

const W = 342;
const PHONE_WIDTH = 390;

const run = (events: ReviewCardEvent[], from: ReviewCardState = idle) =>
  events.reduce(reviewCardReducer, from);

/** `right` leans, `right!` is engaged, `-` is nothing. Each frame starts from the one before. */
function walk(path: number[], room = OPEN_ROOM): string[] {
  let selection: SwipeSelection = null;
  return path.map((dx) => {
    selection = nextSelection(selection, { dx, width: W, room });
    return selection ? `${selection.side}${selection.engaged ? '!' : ''}` : '-';
  });
}

describe('swipeEngageAt', () => {
  it('asks for 45% of the card width either way when the finger has the room', () => {
    const offset = { dx: 0, width: 342, room: OPEN_ROOM };
    expect(swipeEngageAt('right', offset)).toBeCloseTo(153.9);
    expect(swipeEngageAt('left', offset)).toBeCloseTo(153.9);
  });
});

describe('which option a drag selects', () => {
  it.each<[string, number[], string[]]>([
    ['nothing leans inside the dead zone', [0, 5, -5, 15, -15], ['-', '-', '-', '-', '-']],
    [
      'tremor on the lean edge leans once',
      [14, 17, 13, 18, 9, 17],
      ['-', 'right', 'right', 'right', 'right', 'right'],
    ],
    ['wobble across the centre stays unlit', [20, 3, -3, 3, -3], ['right', '-', '-', '-', '-']],
    [
      'jitter on the right engage line engages once',
      [150, 155, 150, 156, 125, 155],
      ['right', 'right!', 'right!', 'right!', 'right!', 'right!'],
    ],
    [
      'jitter on the right release line lets go once',
      [160, 122, 118, 122, 118, 150, 155],
      ['right!', 'right!', 'right', 'right', 'right', 'right', 'right!'],
    ],
    [
      'jitter on the left engage line engages once',
      [-150, -155, -150, -156, -125],
      ['left', 'left!', 'left!', 'left!', 'left!'],
    ],
    [
      'a deliberate change from right to left still switches',
      [160, 60, 0, -60, -160],
      ['right!', 'right', '-', 'left', 'left!'],
    ],
    ['a frame that jumps across goes straight to the other side', [160, -160], ['right!', 'left!']],
  ])('%s', (_name, path, expected) => {
    expect(walk(path)).toEqual(expected);
  });

  it('hands back the same selection while nothing changes, so the UI thread does no work', () => {
    const offset = { dx: 160, width: W, room: OPEN_ROOM };
    const engaged = nextSelection(null, offset);
    expect(nextSelection(engaged, { ...offset, dx: 170 })).toBe(engaged);
  });

  it('reports one armed change, and so one haptic, through jitter on the engage line', () => {
    let selection: SwipeSelection = null;
    let last: SwipeIntent = null;
    const sent: SwipeIntent[] = [];
    for (const dx of [150, 155, 150, 156, 148, 158, 151, 157]) {
      selection = nextSelection(selection, { dx, width: W, room: OPEN_ROOM });
      const now = selectionIntent(selection, true);
      if (now !== last) sent.push(now);
      last = now;
    }
    expect(sent).toEqual(['approve']);
    expect(armedDecision(run(sent.map((intent) => ({ type: 'drag', intent }))))).toBe('approve');
  });

  it('a right swipe without a wallet selects the ask, which arms nothing', () => {
    const selection = nextSelection(null, { dx: 200, width: W, room: OPEN_ROOM });
    const intent = selectionIntent(selection, false);
    expect(intent).toBe('needsWallet');
    expect(run([{ type: 'drag', intent }])).toEqual({ kind: 'dragging' });
    expect(run([{ type: 'release', intent }])).toEqual({ kind: 'needsInput', field: 'wallet' });
  });
});

describe('where the finger starts', () => {
  const from = (x: number) => swipeRoom(x, PHONE_WIDTH);

  it('measures the room from the touch to each side of the screen', () => {
    expect(from(340)).toEqual({ right: 50, left: 340 });
  });

  it.each<[string, number, number[], string[]]>([
    ['a start at the left needs the normal 45% of the card', 40, [150, 155], ['right', 'right!']],
    ['a start at the centre needs 60% of the 195 to the edge', 195, [110, 118], ['right', 'right!']],
    [
      'a start near the right edge engages Approve with the 30 it needs',
      340,
      [20, 29, 31],
      ['right', 'right', 'right!'],
    ],
    [
      'the last px of the card still reaches Approve, on the floor of 20',
      366,
      [17, 19, 21],
      ['right', 'right', 'right!'],
    ],
    ['a twitch beside the edge engages nothing', 366, [8, 14, 8], ['-', '-', '-']],
    [
      'a start near the left edge engages Not mine the same way',
      50,
      [-20, -29, -31],
      ['left', 'left', 'left!'],
    ],
    [
      'jitter on the short engage line engages once',
      340,
      [29, 31, 29, 32, 25, 31],
      ['right', 'right!', 'right!', 'right!', 'right!', 'right!'],
    ],
    [
      'the short release band is still 12 wide, so jitter on it lets go once',
      340,
      [31, 19, 17, 19, 17, 29, 31],
      ['right!', 'right!', 'right', 'right', 'right', 'right', 'right!'],
    ],
  ])('%s', (_name, x, path, expected) => {
    expect(walk(path, from(x))).toEqual(expected);
  });

  it('a highlighted option near the edge is the one the release commits', () => {
    const selection = nextSelection(null, { dx: 31, width: W, room: from(340) });
    expect(selection).toEqual({ side: 'right', engaged: true });
    expect(
      releaseIntent(selection, { dx: 31, dy: 0, vx: 0, vy: 0, width: W, canApprove: true }),
    ).toBe('approve');
  });

  it('a fling from the left still commits before anything engages', () => {
    const selection = nextSelection(null, { dx: 60, width: W, room: from(40) });
    expect(selection).toEqual({ side: 'right', engaged: false });
    expect(
      releaseIntent(selection, { dx: 60, dy: 0, vx: 1500, vy: 0, width: W, canApprove: true }),
    ).toBe('approve');
  });
});

describe('how far a swipe leans', () => {
  const open = { width: W, room: OPEN_ROOM, canApprove: true };

  it('grows from the first pixel to the engage line, and turns negative to the left', () => {
    expect(swipeLean(0, open)).toBe(0);
    expect(swipeLean(1.539, open)).toBeCloseTo(0.01);
    expect(swipeLean(76.95, open)).toBeCloseTo(0.5);
    expect(swipeLean(-76.95, open)).toBeCloseTo(-0.5);
    expect(swipeLean(400, open)).toBe(1);
    expect(swipeLean(-400, open)).toBe(-1);
  });

  it('fills on the short engage line beside an edge', () => {
    expect(swipeLean(15, { ...open, room: swipeRoom(340, PHONE_WIDTH) })).toBe(0.5);
  });

  it('with no wallet, fills where the slowed card is when Pick wallet engages', () => {
    const engageX = rubberband(swipeEngageAt('right', { dx: 1, width: W, room: OPEN_ROOM }), W);
    expect(engageX).toBeLessThan(W * 0.45);
    expect(swipeLean(engageX, { ...open, canApprove: false })).toBeCloseTo(1);
  });

  it('stays at rest before the card has a width', () => {
    expect(swipeLean(0, { ...open, width: 0 })).toBe(0);
  });
});

describe('swipeBadge', () => {
  const drag = (toward: number, engaged = 0) => swipeBadge({ toward, leaving: 0, engaged });

  it('is unseen at rest and on the side the card leaves', () => {
    expect(drag(0)).toMatchObject({ travel: 0, opacity: 0 });
    expect(drag(-0.7)).toMatchObject({ travel: 0, opacity: 0 });
  });

  it('comes in, grows and shows by equal steps for equal steps of the card', () => {
    const at = [0, 0.25, 0.5, 0.75, 1].map((toward) => drag(toward));
    for (const key of ['travel', 'opacity', 'scale'] as const) {
      const steps = at.slice(1).map((badge, i) => badge[key] - at[i]![key]);
      expect(steps[0]).toBeGreaterThan(0);
      steps.forEach((step) => expect(step).toBeCloseTo(steps[0]!));
    }
  });

  it('turns solid and a little larger once letting go commits', () => {
    expect(drag(1).opacity).toBeLessThan(1);
    expect(drag(1, 1).opacity).toBe(1);
    expect(drag(1, 1).scale).toBeGreaterThan(drag(1).scale);
  });

  it('fades where it stood after the decision, on its own side only', () => {
    expect(swipeBadge({ toward: 0, leaving: 1, engaged: 1 })).toEqual(drag(1, 1));
    expect(swipeBadge({ toward: 0, leaving: 0.5, engaged: 0 })).toMatchObject({ travel: 1, opacity: 0.5 });
    expect(swipeBadge({ toward: 0, leaving: -1, engaged: 0 }).opacity).toBe(0);
  });
});

describe('what the release commits', () => {
  const none: SwipeSelection = null;
  const lean: SwipeSelection = { side: 'right', engaged: false };
  const right: SwipeSelection = { side: 'right', engaged: true };
  const left: SwipeSelection = { side: 'left', engaged: true };

  it.each<[string, SwipeSelection, [number, number, number, number], SwipeIntent]>([
    ['an engaged option, held still', right, [160, 0, 0, 0], 'approve'],
    ['an engaged option, drifting back slowly', right, [130, 0, -300, 0], 'approve'],
    ['an engaged option, flung back against', right, [130, 0, -1200, 0], null],
    ['an engaged Not mine', left, [-160, 0, 0, 0], 'notMine'],
    ['a drag short of the line, held still', lean, [150, 0, 0, 0], null],
    ['a gentle lift the old projection committed', lean, [60, 0, 300, 0], null],
    ['a fling from 30% of the card', lean, [103, 0, 2000, 0], 'approve'],
    ['a short fast flick', none, [50, 0, 1500, 0], 'approve'],
    ['a twitch that hardly moved the card', none, [30, 0, 1500, 0], null],
    ['a fling left', none, [-60, 0, -1500, 0], 'notMine'],
    ['a fling down decides nothing', none, [0, 80, 0, 1500], null],
    ['a fling up decides nothing', none, [0, -80, 0, -2000], null],
    ['a fling mostly down with a sideways drift decides nothing', none, [50, 120, 900, 2000], null],
    ['a fling from the far side of the centre', none, [-30, 0, 2000, 0], null],
    ['a diagonal fling goes the way it mostly travels', none, [100, 30, 1400, 900], 'approve'],
  ])('%s', (_name, selection, [dx, dy, vx, vy], expected) => {
    expect(releaseIntent(selection, { dx, dy, vx, vy, width: W, canApprove: true })).toBe(expected);
  });

  it('an engaged right swipe or a right fling asks for a wallet when there is none', () => {
    const swipe = { dy: 0, vy: 0, width: W, canApprove: false };
    expect(releaseIntent(right, { ...swipe, dx: 160, vx: 0 })).toBe('needsWallet');
    expect(releaseIntent(none, { ...swipe, dx: 60, vx: 1500 })).toBe('needsWallet');
  });

  it('keeps the committed side lit for the flight, and lets go on a snap-back', () => {
    expect(releasedSelection(null, 'notMine')).toEqual({ side: 'left', engaged: true });
    expect(releasedSelection(null, 'approve')).toEqual({ side: 'right', engaged: true });
    expect(releasedSelection(right, null)).toEqual({ side: 'right', engaged: false });
    expect(releasedSelection(right, 'needsWallet')).toEqual({ side: 'right', engaged: false });
    expect(releasedSelection(null, null)).toBeNull();
  });

  it('the release saves what it was given, and nothing returns to idle', () => {
    expect(run([{ type: 'release', intent: 'notMine' }])).toEqual({
      kind: 'saving',
      decision: 'notMine',
    });
    expect(run([{ type: 'drag', intent: 'notMine' }, { type: 'release', intent: null }])).toEqual({
      kind: 'idle',
    });
  });

  it('ignores the pan while a field is editing', () => {
    const editing = run([{ type: 'edit', field: 'amount' }]);
    expect(
      run(
        [
          { type: 'drag', intent: 'approve' },
          { type: 'release', intent: 'approve' },
        ],
        editing,
      ),
    ).toEqual({ kind: 'editing', field: 'amount' });
  });
});

describe('decisions and results', () => {
  it('Approve without a wallet asks for one; after the pick it saves', () => {
    const asked = run([{ type: 'decide', decision: 'approve', canApprove: false }]);
    expect(asked).toEqual({ kind: 'needsInput', field: 'wallet' });
    expect(
      run([{ type: 'resolved' }, { type: 'decide', decision: 'approve', canApprove: true }], asked),
    ).toEqual({ kind: 'saving', decision: 'approve' });
  });

  it('a failed save shows the error, and a done save returns to idle for the next card', () => {
    const saving: ReviewCardState = { kind: 'saving', decision: 'approve' };
    expect(
      reviewCardReducer(saving, {
        type: 'result',
        result: { status: 'error', message: "Couldn't save. Try again." },
      }),
    ).toEqual({ kind: 'error', message: "Couldn't save. Try again." });
    expect(
      reviewCardReducer(saving, {
        type: 'result',
        result: { status: 'needsInput', field: 'destination' },
      }),
    ).toEqual({ kind: 'needsInput', field: 'destination' });
  });
});

describe('cardHeightFor', () => {
  it('stands a bank card upright, clamped to the deck', () => {
    expect(cardHeightFor(342, 900)).toBe(542);
    expect(cardHeightFor(342, 480)).toBe(480);
    expect(cardHeightFor(342, -16)).toBe(0);
  });
});

describe('cardFit', () => {
  const ALERT = { place: true, evidence: false, pair: false, similar: true, merchant: false };
  const FULLEST = { place: true, evidence: true, pair: true, similar: true, merchant: false };
  const BARE = { ...ALERT, place: false };

  it('gives the map all the spare height, up to its largest', () => {
    expect(cardFit(ALERT, 560, 1)).toEqual({ evidenceLines: 2, similar: true, merchant: false, headerHeight: 146 });
    expect(cardFit(ALERT, 680, 1)).toEqual({ evidenceLines: 2, similar: true, merchant: false, headerHeight: 160 });
    expect(cardFit(ALERT, 900, 1)).toEqual({ evidenceLines: 2, similar: true, merchant: false, headerHeight: 160 });
  });

  it('fits a band of map across the top of a bank-card shaped card 345 wide', () => {
    expect(cardHeightFor(345, 600)).toBe(547);
    expect(cardFit({ ...ALERT, ago: true }, 547, 1)).toEqual({
      evidenceLines: 2,
      similar: true,
      merchant: false,
      headerHeight: 117,
    });
  });

  it("keeps the checkbox on the owner's phone", () => {
    expect(cardFit({ ...ALERT, ago: true }, 540, 1)).toEqual({
      evidenceLines: 2,
      similar: true,
      merchant: false,
      headerHeight: 110,
    });
  });

  it.each([547, 560, 680])('gives a card %i tall with no place the same header height as the map', (height) => {
    expect(cardFit(BARE, height, 1)).toEqual(cardFit(ALERT, height, 1));
  });

  it('drops the evidence before the checkbox when even the smallest map does not fit', () => {
    expect(cardFit(FULLEST, 552, 1)).toEqual({ evidenceLines: 0, similar: true, merchant: false, headerHeight: 92 });
  });

  it('gives up the No location header before the checkbox on a 360 by 640 phone', () => {
    expect(cardFit(BARE, 422, 1)).toEqual({ evidenceLines: 2, similar: true, merchant: false, headerHeight: 0 });
    expect(cardFit({ ...FULLEST, place: false }, 422, 1)).toEqual({
      evidenceLines: 0,
      similar: false,
      merchant: false,
      headerHeight: 0,
    });
  });

  it('shrinks the map on a 360 by 640 phone, where even the smallest map leaves no room', () => {
    expect(cardFit(ALERT, 422, 1)).toEqual({ evidenceLines: 0, similar: false, merchant: false, headerHeight: 64 });
  });

  it('takes the second line of a long place from the map', () => {
    expect(isLongPlace('Jalan Mawar 7, Kuala Lumpur')).toBe(false);
    expect(isLongPlace('Restoran Nasi Kandar Pelita, Kuala Lumpur')).toBe(true);
    expect(cardFit({ ...ALERT, longPlace: true }, 560, 1)).toEqual({ ...cardFit(ALERT, 560, 1), headerHeight: 128 });
  });

  const PAYMENT = { ...ALERT, merchant: true };

  it('takes the room for the Merchant row from the map', () => {
    expect(cardFit({ ...PAYMENT, ago: true }, 540, 1)).toEqual({ evidenceLines: 2, similar: true, merchant: true, headerHeight: 77 });
    expect(cardFit({ ...PAYMENT, place: false }, 560, 1)).toEqual(cardFit(PAYMENT, 560, 1));
    expect(cardFit(PAYMENT, 900, 1).headerHeight).toBe(160);
  });

  it('leaves the Merchant row out before it costs the header, the evidence or the checkbox', () => {
    expect(cardFit(PAYMENT, 422, 1)).toEqual(cardFit(ALERT, 422, 1));
    expect(cardFit({ ...PAYMENT, place: false }, 422, 1)).toEqual(cardFit(BARE, 422, 1));
    for (const parts of [PAYMENT, { ...FULLEST, merchant: true }, { ...FULLEST, place: false, merchant: true }]) {
      for (let height = 400; height <= 700; height += 1) {
        for (const fontScale of [1, 1.3]) {
          const without = cardFit({ ...parts, merchant: false }, height, fontScale);
          const fit = cardFit(parts, height, fontScale);
          expect({ height, similar: fit.similar, evidence: fit.evidenceLines > 0, header: fit.headerHeight > 0 }).toEqual({
            height,
            similar: without.similar,
            evidence: without.evidenceLines > 0,
            header: without.headerHeight > 0,
          });
        }
      }
    }
  });

  it('keeps the plainest fit on a deck too short for anything', () => {
    expect(cardFit(FULLEST, 100, 1)).toEqual({ evidenceLines: 0, similar: false, merchant: false, headerHeight: 48 });
  });
});
