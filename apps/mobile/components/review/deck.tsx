import { useSelector, useValue } from '@legendapp/state/react';
import type { MinorAmount, ProposedTransaction } from '@repo/types';
import { router } from 'expo-router';
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ComponentProps,
  type ReactNode,
} from 'react';
import {
  ScrollView,
  View,
  useWindowDimensions,
  type LayoutChangeEvent,
} from 'react-native';
import {
  Gesture,
  GestureDetector,
  GestureHandlerRootView,
  type LegacyPanGesture as PanGesture,
} from 'react-native-gesture-handler';
import Animated, {
  ReduceMotion,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSpring,
  withTiming,
  type EntryAnimationsValues,
  type SharedValue,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { AddedForYou } from '@/components/review/added-for-you';
import {
  AutoAddRules,
  useAutoAddRuleItems,
} from '@/components/review/auto-add-rules';
import { CaughtUp, NothingToReview } from '@/components/review/caught-up';
import {
  HistoryToggle,
  RecentlyReviewed,
  historyCount,
  useRecentlyReviewed,
} from '@/components/review/recently-reviewed';
import {
  ReviewCard,
  reviewCardFit,
  type ReviewCardHandlers,
  type ReviewCardModel,
  type WalletLook,
} from '@/components/review/review-card';
import { SwipeBadges } from '@/components/review/swipe-badges';
import { useSwipeLook } from '@/components/review/use-swipe-look';
import { useBudgetProgress } from '@/components/transaction/use-budget-progress';
import { Press } from '@/components/ui/press';
import { Text } from '@/components/ui/text';
import type { DuplicateMatch } from '@/lib/ai/duplicates';
import { useUserId } from '@/lib/auth/use-user-id';
import { useMainCurrency } from '@/lib/finance/main-currency';
import {
  categoriesForUser$,
  transactions$,
  walletsForUser$,
} from '@/lib/finance/selectors';
import * as haptics from '@/lib/haptics';
import { playCue } from '@/lib/sounds';
import { springs } from '@repo/design';
import {
  alertForReceipt,
  captureClues,
  guessCategory,
  receiptMatchText,
  retypeEdits,
  reviewStatus,
  timesFiled,
  type FinanceTransaction,
  type RejectedProposal,
  compactWalletNames,
  merchantLabel,
  paymentName,
  type FinanceCategory,
  type FinanceWallet,
  dateLabel,
  daysAgo,
  formatMoney,
  formatSignedMoney,
  walletChoices,
} from '@repo/core';
import { pickNewCategory } from '@/lib/categories/new-category';
import { undoPairing } from '@/lib/proposals/pairing';
import { captureSourceLabel, captureTime } from '@/lib/proposals/capture-source';
import {
  approve,
  attachReceipt,
  duplicateOf,
  moveBackToReview,
  notATransfer,
  notMine,
  reviewType,
  samePayment,
  undo,
  type ReviewEdits,
  type ReviewOutcome,
  type ReviewResult,
} from '@/lib/proposals/review-actions';
import {
  armedDecision,
  canDrag,
  cardHeightFor,
  DECISION_SIDE,
  idle,
  nextSelection,
  OPEN_ROOM,
  releasedSelection,
  releaseIntent,
  reviewCardReducer,
  selectionIntent,
  rubberband,
  SWIPE_ENGAGE_SHARE,
  swipeRoom,
  type EditField,
  type ReviewCardEvent,
  type ReviewCardState,
  type ReviewDecision,
  type SwipeIntent,
  type SwipeRoom,
  type SwipeSelection,
  type SwipeSide,
} from '@/lib/proposals/review-card-state';
import { toCategoryTiles } from '@/lib/sheet/category-tiles';
import { openSheet, type WalletOption } from '@/lib/sheet/sheet-store';
import { likelySpot } from '@/lib/capture/place-search';
import { nameEverywhere, pickMerchant } from '@/lib/merchants/pick-merchant';
import { listMerchantAliases } from '@/lib/supabase/merchant-aliases';
import { useCapturePlaces } from '@/lib/proposals/capture-place';
import { listAwaitingReview } from '@/lib/supabase/proposed-transactions';
import { tid } from '@/lib/test-ids';
import { showToast } from '@/lib/toast/toast-store';
import { getDefaultWalletId } from '@/lib/wallets/default-wallet';
import {
  lastWalletForMerchant,
  resolveInitialWalletId,
} from '@/lib/wallets/proposal-wallet';
import { deviceCalendar } from '@/lib/dates/device-calendar';
import { useMerchantAliases, usePlaceMemories } from '@/hooks/use-user-lists';

const UNDER_SCALE = 0.96;
/** The next card waits unseen until the top card moves, which keeps its repeated ids out of a device test's view. */
const UNDER_REVEAL_REACH = 0.08;
const TILT_PER_WIDTH_DEG = 12;
const CARD_INSET = 24;
const CARD_MARGIN = 8;
const LIFT = '0 12px 32px rgba(23,24,26,0.18)';
const OFFSTAGE_X = 1.6;
const ARRIVE_FADE_MS = 180;
const CUE_FADE_MS = 220;

const ignore = () => {};
/** The card underneath takes no touches, so nothing here ever runs. */
const UNDER_HANDLERS: ReviewCardHandlers = {
  onEdit: ignore,
  onCancelEdit: ignore,
  onSaveName: ignore,
  onPickMerchant: ignore,
  onSaveAmount: ignore,
  onPickType: ignore,
  onPickCategory: ignore,
  onPickWallet: ignore,
  onPickDestination: ignore,
  onPickPlace: ignore,
  onRemovePlace: ignore,
  onToggleSimilar: ignore,
  onPair: ignore,
  onDecide: ignore,
};

const noExit = () => ({ id: '', flown: false, done: false });

function arriveFrom(side: SwipeSide | null, width: number, reduceMotion: boolean) {
  const fromX = side === 'right' ? width * OFFSTAGE_X : -width * OFFSTAGE_X;
  const tilt = `${Math.sign(fromX) * OFFSTAGE_X * TILT_PER_WIDTH_DEG}deg`;
  return (_values: EntryAnimationsValues) => {
    'worklet';
    if (!side || reduceMotion) {
      return {
        initialValues: { opacity: 0 },
        animations: {
          opacity: withTiming(1, { duration: ARRIVE_FADE_MS, reduceMotion: ReduceMotion.Never }),
        },
      };
    }
    return {
      initialValues: {
        transform: [{ translateX: fromX }, { rotate: tilt }],
      },
      animations: {
        transform: [
          { translateX: withSpring(0, springs.sheet) },
          { rotate: withSpring('0deg', springs.sheet) },
        ],
      },
    };
  };
}

function reconcile(
  queue: ProposedTransaction[],
  live: ProposedTransaction[],
  decided: ReadonlySet<string>,
  leaving: string | null,
): ProposedTransaction[] {
  const byId = new Map(live.map((p) => [p.id, p]));
  const kept = queue
    .filter((p) => byId.has(p.id) || p.id === leaving)
    .map((p) => {
      const now = byId.get(p.id);
      return now && now.updatedAt !== p.updatedAt ? now : p;
    });
  const keptIds = new Set(kept.map((p) => p.id));
  const next = [...kept, ...live.filter((p) => !keptIds.has(p.id) && !decided.has(p.id))];
  // The selector builds new objects on every render; an unchanged deck keeps its array.
  return next.length === queue.length && next.every((p, i) => p === queue[i]) ? queue : next;
}

/** The card for `firstId` goes first; a capture that arrives while the page is open joins the back. */
export function useReviewSession(firstId: string | undefined) {
  const live = useSelector(() => {
    const list = listAwaitingReview();
    const first = firstId ? list.find((p) => p.id === firstId) : undefined;
    return first ? [first, ...list.filter((p) => p.id !== firstId)] : list;
  });
  const [queue, setQueue] = useState(live);
  const [results, setResults] = useState<ReviewOutcome[]>([]);
  const decided = useRef(new Set<string>());
  const leaving = useRef<string | null>(null);

  useEffect(() => {
    setQueue((current) => reconcile(current, live, decided.current, leaving.current));
  }, [live]);

  const decide = useCallback((outcome: ReviewOutcome) => {
    decided.current.add(outcome.proposal.id);
    setResults((all) => [...all, outcome]);
  }, []);

  const remove = useCallback((id: string) => {
    if (leaving.current === id) leaving.current = null;
    setQueue((current) => current.filter((p) => p.id !== id));
  }, []);

  const reopen = useCallback((proposal: ProposedTransaction) => {
    decided.current.delete(proposal.id);
    setResults((all) => all.filter((o) => o.proposal.id !== proposal.id));
    setQueue((current) => [proposal, ...current.filter((p) => p.id !== proposal.id)]);
  }, []);
  const restore = useCallback((outcome: ReviewOutcome) => reopen(outcome.proposal), [reopen]);

  /** The card flying out stays in the deck after its row leaves the store, until it is gone. */
  const setLeaving = useCallback((id: string | null) => {
    leaving.current = id;
  }, []);

  /** Without the card still flying out, which is in `queue` and already in `results`. */
  const waiting = useMemo(() => {
    const done = new Set(results.map((outcome) => outcome.proposal.id));
    return queue.filter((proposal) => !done.has(proposal.id));
  }, [queue, results]);

  return { queue, waiting, results, setLeaving, decide, remove, restore, reopen };
}

type ReviewSession = ReturnType<typeof useReviewSession>;

type Category = Omit<FinanceCategory, 'displayOrder' | 'rank' | 'createdAt' | 'updatedAt'>;

type Lookups = {
  wallets: FinanceWallet[];
  categories: Category[];
  aliases: ReturnType<typeof listMerchantAliases>;
};

function walletLook(wallets: FinanceWallet[], id: string | null | undefined): WalletLook | null {
  const wallet = id ? wallets.find((w) => w.id === id) : undefined;
  return wallet
    ? {
        name: compactWalletNames(wallets)[wallet.id],
        fullName: wallet.name,
        icon: wallet.icon ?? 'wallet-outline',
        color: wallet.color,
        mdi: true,
      }
    : null;
}

function duplicateText(match: DuplicateMatch, currency: string): string {
  if (match.kind === 'transfer_pair') return 'Looks like money moving between two of your wallets.';
  const { target } = match;
  const amount = formatMoney((target.amountMinor ?? 0) as MinorAmount, target.currency || currency);
  return `You may already have this: ${target.merchant ?? 'a payment'} ${amount} on ${dateLabel(deviceCalendar.dayKey(target.at), deviceCalendar.dayKey(new Date()))}.`;
}

function countedOnceText(proposal: ProposedTransaction): string | null {
  const absorbed = proposal.pairing?.absorbed;
  if (!absorbed) return null;
  const label = captureSourceLabel(absorbed);
  const quote = absorbed.notificationBody ?? absorbed.sourceText;
  const from = absorbed.sourceType === 'notification' ? `the ${label}` : label;
  return quote ? `Counted once with ${from}: “${quote}”` : `Counted once with ${from}.`;
}

function pairControl(
  proposal: ProposedTransaction,
  duplicate: DuplicateMatch | null,
): ReviewCardModel['pair'] {
  if (proposal.pairing) {
    return { kind: 'not-same-payment', label: 'Not the same payment', hint: null };
  }
  if (duplicate) {
    return pairOffer(duplicate);
  }
  if (proposal.type === 'transfer' && proposal.sourceType === 'notification') {
    return proposal.walletId
      ? { kind: 'not-a-transfer', label: "It's spending", hint: 'Approve keeps it a transfer.' }
      : { kind: 'not-a-transfer', label: "It's income", hint: 'Approve keeps it a transfer.' };
  }
  return null;
}

function pairOffer(duplicate: DuplicateMatch): NonNullable<ReviewCardModel['pair']> {
  return duplicate.kind === 'transfer_pair'
    ? { kind: 'its-a-transfer', label: "It's a transfer", hint: 'Approve keeps both.' }
    : { kind: 'same-payment', label: 'Same payment', hint: 'Approve keeps both.' };
}

/** Who was paid: the merchant the user picked for this payment alone, else as the capture has it. */
function merchantOf(proposal: ProposedTransaction, edits: ReviewEdits): string | null {
  return edits.merchant === undefined ? proposal.merchant : edits.merchant || null;
}

function displayName(proposal: ProposedTransaction, edits: ReviewEdits, lookups: Lookups) {
  const { title = null } = edits;
  const merchant = merchantOf(proposal, edits);
  return (
    paymentName({ title, merchant, description: proposal.description }, lookups.aliases) ??
    (reviewType(proposal, edits) === 'transfer' ? 'Transfer' : 'Capture')
  );
}

function walletIdOf(proposal: ProposedTransaction, edits: ReviewEdits, wallets: FinanceWallet[]) {
  return edits.walletId !== undefined
    ? edits.walletId
    : resolveInitialWalletId(proposal, wallets, getDefaultWalletId());
}

function underReach(
  coveredBy: string | null,
  topId: SharedValue<string | null>,
  x: SharedValue<number>,
  arrive: SharedValue<number>,
  width: number,
) {
  'worklet';
  // Until `topId` catches up, x still belongs to the card that just left.
  if (topId.get() !== coveredBy) return 0;
  return Math.min(1, Math.max(arrive.get(), Math.abs(x.get()) / (width * SWIPE_ENGAGE_SHARE)));
}

/** Keyed per card, so the card underneath is the same mounted card when it comes on top. Each slot owns its pan: mounting a detector writes a new handler tag onto its gesture, so a gesture shared between detectors sends the next card's config to the wrong view. */
function DeckSlot({
  id,
  coveredBy,
  topId,
  x,
  y,
  arrive,
  width,
  makePan,
  dragEnabled,
  entering,
  lift,
  children,
}: {
  id: string;
  coveredBy: string | null;
  topId: SharedValue<string | null>;
  x: SharedValue<number>;
  y: SharedValue<number>;
  /** 1 while a restored card is on its way home, so the card below settles as it lands. */
  arrive: SharedValue<number>;
  width: number;
  makePan: (id: string, enabled: boolean) => PanGesture;
  dragEnabled: boolean;
  entering: ComponentProps<typeof Animated.View>['entering'];
  /** Top card only. Beside the card, not around it, so the card keeps its place when it comes on top. */
  lift?: ReactNode;
  children: ReactNode;
}) {
  const motion = useAnimatedStyle(() => {
    if (topId.get() === id) {
      return {
        transform: [
          { translateX: x.get() },
          { translateY: y.get() },
          { rotate: `${width ? (x.get() / width) * TILT_PER_WIDTH_DEG : 0}deg` },
          { scale: 1 },
        ],
      };
    }
    return {
      transform: [
        { translateX: 0 },
        { translateY: 0 },
        { rotate: '0deg' },
        { scale: UNDER_SCALE + (1 - UNDER_SCALE) * underReach(coveredBy, topId, x, arrive, width) },
      ],
    };
  });
  const face = useAnimatedStyle(() => ({
    opacity:
      topId.get() === id
        ? 1
        : Math.min(1, underReach(coveredBy, topId, x, arrive, width) / UNDER_REVEAL_REACH),
  }));
  const top = coveredBy === null;
  const enabled = top && dragEnabled;
  const pan = useMemo(() => makePan(id, enabled), [makePan, id, enabled]);
  return (
    <View
      pointerEvents={top ? 'box-none' : 'none'}
      accessibilityElementsHidden={!top}
      importantForAccessibility={top ? 'auto' : 'no-hide-descendants'}
      className="absolute inset-y-0 justify-center"
      style={{ left: CARD_INSET, width }}
    >
      <GestureDetector gesture={pan}>
        <Animated.View
          testID={tid('review', top ? 'card' : 'next-card')}
          style={[{ transformOrigin: '50% 90%' }, motion]}
        >
          <Animated.View style={face}>
            <Animated.View
              style={{ transformOrigin: '50% 90%' }}
              entering={entering}
            >
              {lift}
              {children}
            </Animated.View>
          </Animated.View>
        </Animated.View>
      </GestureDetector>
    </View>
  );
}

function CardShadow({ held }: { held: SharedValue<number> }) {
  const shadow = useAnimatedStyle(() => ({ opacity: held.get() }));
  return (
    <Animated.View
      pointerEvents="none"
      className="absolute inset-0 rounded-card"
      style={[{ boxShadow: LIFT }, shadow]}
    />
  );
}

function flyOut(
  decision: ReviewDecision,
  x: SharedValue<number>,
  y: SharedValue<number>,
  carry: SharedValue<number>,
  width: number,
  vx: number,
  vy: number,
  onFlown: () => void,
) {
  'worklet';
  const done = (finished?: boolean) => {
    'worklet';
    if (!finished) return;
    // x goes to the next card, so the option's badge is held here to fade out on its own.
    carry.set(decision === 'approve' ? 1 : -1);
    scheduleOnRN(onFlown);
  };
  const clamp = { ...springs.sheet, overshootClamping: true };
  const edge = width * OFFSTAGE_X;
  x.set(withSpring(decision === 'approve' ? edge : -edge, { ...clamp, velocity: vx }, done));
  y.set(withSpring(y.get() + vy * 0.12, { ...clamp, velocity: vy }));
}

export function ReviewDeck({ session }: { session: ReviewSession }) {
  const userId = useUserId();
  const mainCurrency = useMainCurrency();
  const wallets = useValue(walletsForUser$(userId));
  const categories = useValue(categoriesForUser$(userId));
  const ledger = useValue(transactions$({ userId }));
  const aliases = useMerchantAliases(userId);
  const memories = usePlaceMemories(userId);
  const progress = useBudgetProgress(userId);
  const lookups = useMemo<Lookups>(
    () => ({ wallets, categories, aliases }),
    [wallets, categories, aliases],
  );

  const { queue, results, setLeaving, decide, remove, restore, reopen } = session;
  const history = useRecentlyReviewed();
  const hasRules = useAutoAddRuleItems().length > 0;
  const [historyOpen, setHistoryOpen] = useState(false);
  const moveBack = useCallback(
    (proposal: RejectedProposal) => {
      moveBackToReview(proposal);
      const reopened = listAwaitingReview().find((p) => p.id === proposal.id);
      if (reopened) reopen(reopened);
      setHistoryOpen(false);
      showToast({ text: 'Moved back to review' });
    },
    [reopen],
  );
  const top = queue[0];
  const under = queue[1];
  const [edits, setEdits] = useState<Record<string, ReviewEdits>>({});
  const [duplicates, setDuplicates] = useState<Record<string, DuplicateMatch | null>>({});
  const [card, setCard] = useState<ReviewCardState>(idle);
  const cardRef = useRef(card);
  const [area, setArea] = useState({ width: 0, height: 0 });

  const send = useCallback((event: ReviewCardEvent) => {
    const next = reviewCardReducer(cardRef.current, event);
    cardRef.current = next;
    setCard(next);
    return next;
  }, []);

  const x = useSharedValue(0);
  const y = useSharedValue(0);
  const carry = useSharedValue(0);
  const startX = useSharedValue(0);
  const startY = useSharedValue(0);
  const room = useSharedValue<SwipeRoom>(OPEN_ROOM);
  const selection = useSharedValue<SwipeSelection>(null);
  const topId = useSharedValue<string | null>(top?.id ?? null);
  const held = useSharedValue(false);
  const arrive = useSharedValue(0);
  const exit = useRef(noExit());
  const reduceMotion = useReducedMotion();
  const [arrival, setArrival] = useState<{
    id: string;
    side: SwipeSide | null;
  } | null>(null);

  const shownId = useRef<string | undefined>(undefined);
  useLayoutEffect(() => {
    if (shownId.current === top?.id) return;
    shownId.current = top?.id;
    topId.set(top?.id ?? null);
    x.set(0);
    y.set(0);
    carry.set(withTiming(0, { duration: CUE_FADE_MS }));
    selection.set(null);
    cardRef.current = idle;
    setCard(idle);
  }, [top?.id, topId, x, y, carry, selection]);

  const checkDuplicate = useCallback((proposal: ProposedTransaction) => {
    void duplicateOf(proposal)
      .catch(() => null)
      .then((match) => setDuplicates((all) => ({ ...all, [proposal.id]: match })));
  }, []);
  // The next card shows its warning before it is on top. On top it is checked again, because
  // approving the card before it can be what made it a duplicate.
  useEffect(() => {
    if (top) checkDuplicate(top);
  }, [top, checkDuplicate]);
  useEffect(() => {
    if (under) checkDuplicate(under);
  }, [under, checkDuplicate]);

  const picks = useMemo(
    () => Object.fromEntries(Object.entries(edits).map(([id, own]) => [id, own.place])),
    [edits],
  );
  const { shownPlace, capturedPlace } = useCapturePlaces([top, under], picks, memories);

  const ledgerById = useMemo(
    () => ({ transactionsById: Object.fromEntries(ledger.map((row: FinanceTransaction) => [row.id, row])) }),
    [ledger],
  );
  const receiptPaymentOf = useCallback(
    (proposal: ProposedTransaction) => (proposal.pairing ? null : alertForReceipt(ledgerById, proposal, deviceCalendar, lookups.aliases)),
    [ledgerById, lookups.aliases],
  );

  const topEdits = top ? (edits[top.id] ?? {}) : {};
  const topWalletId = top ? walletIdOf(top, topEdits, wallets) : null;
  const canApprove = !!topWalletId;
  const cardWidth = Math.max(0, area.width - CARD_INSET * 2);
  const cardHeight = cardHeightFor(cardWidth, area.height - CARD_MARGIN * 2);
  const screen = useWindowDimensions();
  const look = useSwipeLook({ x, carry, selection, room, held, width: cardWidth, canApprove });

  const setEdit = useCallback((id: string, patch: ReviewEdits) => {
    setEdits((all) => ({ ...all, [id]: { ...all[id], ...patch } }));
  }, []);

  const walletOptions = useMemo<WalletOption[]>(
    () =>
      walletChoices(
        wallets.filter((w) => w.isActive),
        mainCurrency,
      ),
    [wallets, mainCurrency],
  );

  const pickWallet = useCallback(
    async (field: 'wallet' | 'destination') => {
      if (!top) return;
      const current = walletIdOf(top, edits[top.id] ?? {}, wallets);
      const destination = field === 'destination';
      const picked = await openSheet({
        kind: 'wallet',
        title: destination
          ? 'Moves to'
          : !current
            ? 'Which wallet?'
            : reviewType(top, edits[top.id] ?? {}) === 'income'
              ? 'Paid into'
              : 'Paid from',
        wallets: destination
          ? walletChoices(walletOptions, mainCurrency, {
              lockedTo: wallets.find((each) => each.id === current)?.currency,
              exclude: current,
            })
          : walletOptions,
        selectedId: destination
          ? (edits[top.id]?.transferToWalletId ?? top.transferToWalletId)
          : current,
        suggestedId:
          destination || current
            ? null
            : lastWalletForMerchant(
                top.merchant,
                ledger,
                new Set(walletOptions.map((w) => w.id)),
              ),
      });
      if (picked?.walletId) {
        setEdit(top.id, destination ? { transferToWalletId: picked.walletId } : { walletId: picked.walletId });
      }
      send({ type: 'resolved' });
    },
    [top, edits, wallets, walletOptions, mainCurrency, ledger, setEdit, send],
  );

  const pickCategory = useCallback(async () => {
    if (!top) return;
    const kind = reviewType(top, edits[top.id] ?? {}) === 'income' ? 'income' : 'expense';
    const selected =
      edits[top.id]?.categoryId !== undefined ? edits[top.id]!.categoryId! : top.categoryId;
    const picked = await openSheet({
      kind: 'category',
      title: 'Choose category',
      currency: mainCurrency,
      categories: toCategoryTiles(
        categories.filter((c) => c.isActive && c.type === kind),
        progress,
        mainCurrency,
      ),
      selectedId: selected,
      suggestedIds: guessCategory(captureClues({ ...top, merchant: merchantOf(top, edits[top.id] ?? {}), type: kind }), ledger, categories).suggestions,
      onCreate: () =>
        void pickNewCategory(kind).then((created) => created && setEdit(top.id, { categoryId: created })),
    });
    if (picked) setEdit(top.id, { categoryId: picked });
  }, [top, edits, categories, progress, mainCurrency, ledger, setEdit]);

  const pickPlace = useCallback(async () => {
    if (!top) return;
    const picked = await openSheet({
      kind: 'place',
      start: (shownPlace(top) ?? capturedPlace(top))?.saved ?? null,
      near: likelySpot(top.merchant, ledger),
      past: { transactions: ledger, currency: top.currency, aliases },
    });
    if (picked) setEdit(top.id, { place: picked });
  }, [top, shownPlace, capturedPlace, ledger, aliases, setEdit]);

  /** A name that only repeats the merchant, or an emptied field, goes back to showing the merchant. */
  const saveName = useCallback(
    (name: string) => {
      if (!top) return;
      const own = edits[top.id] ?? {};
      const unnamed = displayName(top, { ...own, title: null }, lookups);
      setEdit(top.id, { title: name && name !== unnamed ? name : null });
    },
    [top, edits, lookups, setEdit],
  );

  const chooseMerchant = useCallback(async () => {
    if (!top) return;
    const { id } = top;
    const before = edits[id]?.merchant;
    const raw = top.sourceType === 'notification' ? top.merchant : null;
    const picked = await pickMerchant({
      type: reviewType(top, edits[id] ?? {}) === 'income' ? 'income' : 'expense',
      merchant: merchantOf(top, edits[id] ?? {}),
      alert: raw === null ? null : { raw, always: before === undefined },
      transactions: ledger,
      aliases: lookups.aliases,
    });
    if (!picked) return;
    if (!picked.always || raw === null || !picked.name) {
      const current = merchantOf(top, edits[id] ?? {});
      if (picked.name !== (current && merchantLabel(current, lookups.aliases))) setEdit(id, { merchant: picked.name ?? '' });
      return;
    }
    try {
      const saved = await nameEverywhere(raw, picked.name, lookups.aliases);
      setEdit(id, { merchant: undefined });
      if (!saved) return;
      showToast({
        ...saved,
        undo: () => {
          saved.undo();
          setEdit(id, { merchant: before });
        },
      });
    } catch (error) {
      showToast({ text: error instanceof Error ? error.message : "Couldn't save the name.", tone: 'removed' });
    }
  }, [top, edits, ledger, lookups, setEdit]);

  const removePlace = useCallback(() => {
    if (!top) return;
    const { id } = top;
    const before = edits[id]?.place;
    setEdit(id, { place: { kind: 'off' } });
    showToast({
      text: 'Location removed',
      icon: 'map-marker-off-outline',
      undo: () => setEdit(id, { place: before }),
    });
  }, [top, edits, setEdit]);

  const pickType = useCallback(async () => {
    if (!top) return;
    const current = reviewType(top, edits[top.id] ?? {});
    const picked = await openSheet({ kind: 'transactionType', selected: current });
    if (picked && picked !== current) setEdit(top.id, retypeEdits(top, picked));
  }, [top, edits, setEdit]);

  const finishExit = useCallback(
    (part: 'flown' | 'done') => {
      const state = exit.current;
      state[part] = true;
      if (state.flown && state.done) {
        exit.current = noExit();
        remove(state.id);
      }
    },
    [remove],
  );
  const onFlown = useCallback(() => finishExit('flown'), [finishExit]);

  const snapBack = useCallback(() => {
    selection.set(null);
    carry.set(withTiming(0, { duration: CUE_FADE_MS }));
    x.set(withSpring(0, springs.throw));
    y.set(withSpring(0, springs.throw));
  }, [x, y, carry, selection]);

  const endArrival = useCallback(() => setArrival(null), []);

  const bringBack = useCallback(
    (outcome: ReviewOutcome) => {
      const { id } = outcome.proposal;
      const flying = exit.current.id;
      if (flying === id) {
        // Undo beat the fly-out: the card is still on top, so turn it around where it is.
        exit.current = noExit();
        setLeaving(null);
        selection.set(null);
        carry.set(withTiming(0, { duration: CUE_FADE_MS }));
        x.set(withSpring(0, springs.sheet));
        y.set(withSpring(0, springs.sheet));
      } else {
        // The restored card takes over x and y, so a card still flying never reports landing.
        if (flying) finishExit('flown');
        const side = outcome.action === 'pair' || outcome.action === 'attach' ? null : DECISION_SIDE[outcome.action];
        setArrival({ id, side });
        const landed = (finished?: boolean) => {
          'worklet';
          if (finished) scheduleOnRN(endArrival);
        };
        arrive.set(1);
        arrive.set(
          side && !reduceMotion
            ? withSpring(0, springs.sheet, landed)
            : withDelay(
                ARRIVE_FADE_MS,
                withTiming(0, { duration: 0, reduceMotion: ReduceMotion.Never }, landed),
                ReduceMotion.Never,
              ),
        );
      }
      restore(outcome);
    },
    [x, y, carry, selection, arrive, reduceMotion, setLeaving, finishExit, endArrival, restore],
  );

  const toast = useCallback(
    (outcome: ReviewOutcome, title?: string | null) => {
      const undoIt = () => {
        void undo(outcome).then(() => bringBack(outcome));
      };
      if (outcome.action === 'pair') {
        showToast({ text: 'Counted once', icon: 'link-variant', undo: undoIt });
      } else if (outcome.action === 'attach') {
        showToast({ text: 'Receipt added', icon: 'receipt-text-outline', undo: undoIt });
      } else if (outcome.action === 'approve') {
        const name = displayName(outcome.proposal, { title }, lookups);
        const amount = formatSignedMoney(
          outcome.proposal.type === 'income' ? 'income' : outcome.proposal.type === 'transfer' ? 'transfer' : 'expense',
          outcome.proposal.amountMinor ?? 0,
          outcome.proposal.currency,
        );
        showToast({ text: `Approved ${name} ${amount}`, undo: undoIt });
      } else {
        showToast({ text: '1 not mine', icon: 'close', undo: undoIt });
      }
    },
    [lookups, bringBack],
  );

  const modelOf = useCallback(
    (proposal: ProposedTransaction): ReviewCardModel => {
      const own = edits[proposal.id] ?? {};
      const type = reviewType(proposal, own);
      const categoryId = own.categoryId !== undefined ? own.categoryId : proposal.categoryId;
      const category = categoryId ? categories.find((c) => c.id === categoryId) : undefined;
      const amountMinor = (own.amountMinor ?? proposal.amountMinor ?? 0) as MinorAmount;
      const duplicate = duplicates[proposal.id] ?? null;
      const walletId = walletIdOf(proposal, own, wallets);
      const destinationId =
        own.transferToWalletId !== undefined ? own.transferToWalletId : proposal.transferToWalletId;
      const capturedAt = proposal.notificationReceivedAt ?? proposal.createdAt;
      const payment = receiptPaymentOf(proposal);
      const merchant = merchantOf(proposal, own);
      return {
        proposal: proposal,
        type,
        sourceLabel: captureSourceLabel(proposal),
        time: captureTime(capturedAt),
        ago: daysAgo(deviceCalendar.dayKey(capturedAt), deviceCalendar.dayKey(new Date())),
        place: shownPlace(proposal),
        placeRemoved: own.place?.kind === 'off',
        status: reviewStatus({
          hasWallet: !!walletId,
          paired: !!proposal.pairing,
          maybeDuplicate: !!duplicate,
          timesFiled: timesFiled(
            { type, currency: proposal.currency, merchant },
            ledger,
          ),
        }),
        name: displayName(proposal, own, lookups),
        merchant: merchant && merchantLabel(merchant, lookups.aliases),
        amountMinor,
        category: category ? { name: category.name, icon: category.icon, color: category.color } : null,
        wallet: walletLook(wallets, walletId),
        canApprove: !!walletId,
        destination: type === 'transfer' ? walletLook(wallets, destinationId) : undefined,
        evidence: payment
          ? receiptMatchText(payment, walletLook(wallets, payment.walletId)?.name, lookups.aliases, deviceCalendar)
          : (countedOnceText(proposal) ?? (duplicate ? duplicateText(duplicate, proposal.currency) : null)),
        pair: payment ? { kind: 'attach', label: 'Confirm', hint: null } : pairControl(proposal, duplicate),
        // A likely duplicate is not a reason to stop asking about the merchant.
        similar:
          proposal.sourceType === 'notification' && type !== 'transfer' && !own.type && !duplicate
            ? (own.similar ?? true)
            : null,
      };
    },
    [edits, categories, duplicates, wallets, lookups, ledger, shownPlace, receiptPaymentOf],
  );
  const model = useMemo(() => (top ? modelOf(top) : null), [top, modelOf]);
  const underModel = useMemo(() => (under ? modelOf(under) : null), [under, modelOf]);
  // A checkbox the card had no room for was never seen, so it saves no rule.
  const keepsSimilar =
    !!model?.similar && reviewCardFit(model, cardHeight, screen.fontScale).similar;

  const run = useCallback(
    async (decision: ReviewDecision) => {
      if (!top) return;
      const proposal = top;
      exit.current = { id: proposal.id, flown: false, done: false };
      setLeaving(proposal.id);
      if (decision === 'approve') haptics.approve();
      if (decision === 'notMine') haptics.notMine();
      playCue('pop');
      const own = edits[proposal.id] ?? {};
      let result: ReviewResult;
      if (decision === 'approve') {
        result = await approve(proposal, { ...own, walletId: walletIdOf(proposal, own, wallets), similar: keepsSimilar }, shownPlace(proposal));
      } else {
        result = await notMine(proposal);
      }
      send({ type: 'result', result });
      if (result.status === 'done') {
        decide(result.outcome);
        toast(result.outcome, own.title);
        finishExit('done');
        return;
      }
      exit.current = noExit();
      setLeaving(null);
      snapBack();
      if (result.status === 'needsInput') void pickWallet(result.field);
    },
    [top, edits, wallets, shownPlace, keepsSimilar, setLeaving, send, decide, toast, finishExit, snapBack, pickWallet],
  );

  const pair = useCallback(async () => {
    if (!top || !canDrag(cardRef.current)) return;
    const proposal = top;
    const settle = async (join: () => Promise<ReviewResult>) => {
      haptics.approve();
      setLeaving(proposal.id);
      const result = await join();
      if (result.status === 'done') {
        decide(result.outcome);
        toast(result.outcome);
        remove(proposal.id);
      } else {
        setLeaving(null);
        if (result.status === 'error') showToast({ text: result.message, tone: 'removed' });
      }
    };
    const payment = receiptPaymentOf(proposal);
    if (payment) return settle(() => attachReceipt(proposal, payment.id));
    if (!proposal.pairing && !duplicates[proposal.id] && proposal.type === 'transfer') {
      notATransfer(proposal);
      return;
    }
    if (proposal.pairing) {
      await undoPairing(proposal.pairing.absorbed.id);
      showToast({ text: 'Back in Review as its own capture' });
      return;
    }
    const match = duplicates[proposal.id];
    if (match) await settle(() => samePayment(proposal, edits[proposal.id] ?? {}, match));
  }, [top, duplicates, edits, setLeaving, decide, toast, remove, receiptPaymentOf]);

  const onIntent = useCallback(
    (next: SwipeIntent) => {
      const before = armedDecision(cardRef.current);
      const after = armedDecision(send({ type: 'drag', intent: next }));
      if (after && after !== before) haptics.thresholdOn();
      else if (!after && before) haptics.thresholdOff();
    },
    [send],
  );

  const onRelease = useCallback(
    (final: SwipeIntent) => {
      const next = send({ type: 'release', intent: final });
      if (next.kind === 'saving') void run(next.decision);
      else if (next.kind === 'needsInput') void pickWallet(next.field);
    },
    [send, run, pickWallet],
  );

  const decideByAction = useCallback(
    (decision: ReviewDecision) => {
      // A second action while the card is still flying would decide it twice.
      if (exit.current.id === top?.id) return;
      const next = send({ type: 'decide', decision, canApprove });
      if (next.kind === 'saving') {
        selection.set(releasedSelection(null, decision));
        flyOut(decision, x, y, carry, cardWidth, 0, 0, onFlown);
        void run(decision);
      } else if (next.kind === 'needsInput') {
        void pickWallet(next.field);
      }
    },
    [top?.id, send, canApprove, selection, x, y, carry, cardWidth, onFlown, run, pickWallet],
  );

  const screenWidth = screen.width;
  const dragEnabled = !!top && canDrag(card) && cardWidth > 0 && cardHeight > 0;
  const makePan = useCallback(
    (id: string, enabled: boolean) =>
      Gesture.Pan()
        .enabled(enabled)
        .minDistance(6)
        .withTestId(`review.pan.${id}`)
        .onBegin((e) => {
          room.set(swipeRoom(e.absoluteX, screenWidth));
        })
        .onStart(() => {
          startX.set(x.get());
          startY.set(y.get());
          selection.set(null);
          held.set(true);
        })
        .onUpdate((e) => {
          const rawX = startX.get() + e.translationX;
          const rawY = startY.get() + e.translationY;
          x.set(rawX > 0 && !canApprove ? rubberband(rawX, cardWidth) : rawX);
          // Up and down decide nothing, so the card only gives a little that way.
          y.set(rubberband(rawY, cardHeight));
          const before = selection.get();
          // The finger's travel, not the card's: the rubber band would put Pick wallet out of reach.
          const after = nextSelection(before, { dx: rawX, width: cardWidth, room: room.get() });
          if (after === before) return;
          selection.set(after);
          const now = selectionIntent(after, canApprove);
          if (now !== selectionIntent(before, canApprove)) scheduleOnRN(onIntent, now);
        })
        .onEnd((e) => {
          const current = selection.get();
          const final = releaseIntent(current, {
            dx: startX.get() + e.translationX,
            dy: startY.get() + e.translationY,
            vx: e.velocityX,
            vy: e.velocityY,
            width: cardWidth,
            canApprove,
          });
          selection.set(releasedSelection(current, final));
          // First, so the fly-out's landing finds the decision it belongs to.
          scheduleOnRN(onRelease, final);
          if (final === 'approve' || final === 'notMine') {
            flyOut(final, x, y, carry, cardWidth, e.velocityX, e.velocityY, onFlown);
          } else {
            x.set(withSpring(0, { ...springs.throw, velocity: e.velocityX }));
            y.set(withSpring(0, { ...springs.throw, velocity: e.velocityY }));
          }
        })
        .onFinalize(() => {
          held.set(false);
        }),
    [canApprove, cardWidth, cardHeight, screenWidth, x, y, carry, startX, startY, room, selection, held, onIntent, onRelease, onFlown],
  );

  const onLayout = (event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout;
    setArea((current) =>
      current.width === width && current.height === height ? current : { width, height },
    );
  };

  const editing = card.kind === 'editing' ? card.field : null;
  const handlers = useMemo<ReviewCardHandlers | null>(() => {
    if (!top) return null;
    return {
      onEdit: (field: EditField) => send({ type: 'edit', field }),
      onCancelEdit: () => send({ type: 'endEdit' }),
      onSaveName: saveName,
      onSaveAmount: (amountMinor) => setEdit(top.id, { amountMinor }),
      onPickMerchant: () => void chooseMerchant(),
      onPickType: () => void pickType(),
      onPickCategory: () => void pickCategory(),
      onPickWallet: () => void pickWallet('wallet'),
      onPickDestination: () => void pickWallet('destination'),
      onPickPlace: () => void pickPlace(),
      onRemovePlace: removePlace,
      onToggleSimilar: () => {
        const next = edits[top.id]?.similar === false;
        if (next) haptics.toggleOn();
        else haptics.toggleOff();
        setEdit(top.id, { similar: next });
      },
      onPair: () => void pair(),
      onDecide: decideByAction,
    };
  }, [top, edits, send, setEdit, pickType, pickCategory, pickWallet, pickPlace, removePlace, saveName, chooseMerchant, pair, decideByAction]);

  if (!top) {
    const approved = results.filter((o) => o.action === 'approve');
    const notMineCount = results.filter((o) => o.action === 'notMine').length;
    const pairedCount = results.filter((o) => o.action === 'pair' || o.action === 'attach').length;
    const added = approved
      .filter((o) => o.proposal.currency === mainCurrency && o.proposal.type === 'expense')
      .reduce((sum, o) => sum + Number(o.proposal.amountMinor ?? 0), 0);
    const month = new Date().toLocaleString('en-US', { month: 'long' });
    const counts = [
      `${approved.length} approved`,
      `${notMineCount} not mine`,
      ...(pairedCount ? [`${pairedCount} counted once`] : []),
    ].join(', ');
    const sentence = `${counts}. ${added > 0 ? `${formatMoney(added as MinorAmount, mainCurrency)} now counts in ${month}.` : `Nothing new in ${month}.`}`;
    return (
      <View className="flex-1">
        <ScrollView contentContainerClassName="gap-section px-5 pb-8 pt-2">
          {results.length ? <CaughtUp sentence={sentence} /> : <NothingToReview />}
          <AddedForYou />
          <RecentlyReviewed
            groups={history}
            onMoveBack={moveBack}
          />
          <AutoAddRules />
        </ScrollView>
        <View className="px-5 pb-3 pt-1">
          <Press
            testID={tid('review', 'home')}
            onPress={() => router.dismissTo('/')}
            accessibilityLabel="Back to Home"
            radius={{ rest: 26, pressed: 16 }}
            pressedClassName="bg-primary-pressed"
            className="h-[52px] items-center justify-center bg-primary"
          >
            <Text className="text-[15px] leading-[21px] font-display-semibold text-primary-foreground">
              Back to Home
            </Text>
          </Press>
        </View>
      </View>
    );
  }

  const reviewedCount = historyCount(history);
  if (historyOpen) {
    return (
      <ScrollView contentContainerClassName="gap-section px-5 pb-8 pt-2">
        <HistoryToggle
          count={reviewedCount}
          open
          onPress={() => setHistoryOpen(false)}
        />
        <RecentlyReviewed
          groups={history}
          onMoveBack={moveBack}
          heading={false}
        />
        <AutoAddRules />
      </ScrollView>
    );
  }

  const locked = card.kind === 'saving' || card.kind === 'editing';
  const centerY = area.height / 2;

  return (
    <GestureHandlerRootView className="flex-1">
      <View
        testID={tid('review', 'deck')}
        className="flex-1"
        onLayout={onLayout}
      >
        {cardWidth > 0 ? (
          <>
            {under && underModel ? (
              <DeckSlot
                key={under.id}
                id={under.id}
                coveredBy={top.id}
                topId={topId}
                x={x}
                y={y}
                arrive={arrive}
                width={cardWidth}
                makePan={makePan}
                dragEnabled={dragEnabled}
                entering={undefined}
              >
                <ReviewCard
                  model={underModel}
                  editing={null}
                  handlers={UNDER_HANDLERS}
                  canDecide={false}
                  height={cardHeight}
                  interactive={false}
                />
              </DeckSlot>
            ) : null}
            {model && handlers ? (
              <DeckSlot
                key={top.id}
                id={top.id}
                coveredBy={null}
                topId={topId}
                x={x}
                y={y}
                arrive={arrive}
                width={cardWidth}
                makePan={makePan}
                dragEnabled={dragEnabled}
                entering={
                  arrival?.id === top.id
                    ? arriveFrom(arrival.side, cardWidth, reduceMotion)
                    : undefined
                }
                lift={<CardShadow held={look.held} />}
              >
                <ReviewCard
                  model={model}
                  editing={editing}
                  handlers={handlers}
                  canDecide={!locked}
                  height={cardHeight}
                  interactive
                />
              </DeckSlot>
            ) : null}
            {editing || cardHeight === 0 ? null : (
              <SwipeBadges
                swipe={look}
                centerY={centerY}
                canApprove={canApprove}
              />
            )}
          </>
        ) : null}
      </View>
      <View className="h-[60px] justify-end px-5 pb-3 pt-1">
        {card.kind === 'error' ? (
          <Text
            variant="meta"
            className="text-over"
            accessibilityLiveRegion="assertive"
            accessibilityRole="alert"
            numberOfLines={2}
          >
            {card.message}
          </Text>
        ) : reviewedCount || hasRules ? (
          <HistoryToggle
            count={reviewedCount}
            open={false}
            onPress={() => setHistoryOpen(true)}
          />
        ) : null}
      </View>
    </GestureHandlerRootView>
  );
}
