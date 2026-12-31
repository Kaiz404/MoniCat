import type { MinorAmount, ProposedTransaction } from '@repo/types';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { createMMKV } from 'react-native-mmkv';

import { merchantKey, merchantName, toFinanceTransaction, type StoredRow } from '@repo/core';
import {
  financeProjection$,
  rehydrateFinanceProjection,
} from '@/lib/finance/projection';
import { budgetProgress$ } from '@/lib/finance/selectors';
import { readJson } from '@/lib/mmkv/json';
import { budgetLine } from '@/lib/proposals/budget-line';
import { captureBankName } from '@/lib/proposals/capture-source';
import {
  approve,
  dontAskAboutSimilar,
  notMine,
  undo,
  type ReviewOutcome,
} from '@/lib/proposals/review-actions';
import {
  autoAddRules$,
  categories$,
  proposedTransactions$,
  transactions$,
  wallets$,
} from '@/lib/store';
import { withStore } from '@/lib/store/headless-sync';
import { getRecordValues } from '@/lib/store/helpers';
import { listMerchantAliases } from '@/lib/supabase/merchant-aliases';
import { listAwaitingReview } from '@/lib/supabase/proposed-transactions';
import { deleteTransaction } from '@/lib/supabase/transactions';
import { getDefaultWalletId } from '@/lib/wallets/default-wallet';
import { resolveInitialWalletId } from '@/lib/wallets/proposal-wallet';
import { eveningDataOf, handleEveningResponse } from './evening';
import {
  ACCENT,
  WAITING_CHANNEL,
  WAITING_IDENTIFIER,
  buildWaitingNotification,
  AUTO_ADDED_ACTIONS,
  AUTO_ADDED_CATEGORY,
  AUTO_ADDED_CHANNEL,
  AUTO_ADDED_IDENTIFIER,
  APPROVED_ACTIONS,
  APPROVED_CATEGORY,
  APPROVED_MS,
  DECIDED_ACTIONS,
  DECIDED_CATEGORY,
  HEADS_UP_CHANNEL,
  QUIET_CHANNEL,
  REVIEW_ACTIONS,
  REVIEW_CATEGORY,
  addToAutoAddedDigest,
  buildApprovedNotification,
  buildAutoAddedDigestNotification,
  buildAutoAddedNotification,
  buildOpenAppNotification,
  buildReviewNotification,
  buildNotMineNotification,
  identifierFor,
} from './review-notification.core.js';
import { deviceCalendar, deviceZone } from '@/lib/dates/device-calendar';

type Payload = {
  identifier: string;
  channelId: string;
  title: string;
  subtitle: string | null;
  body: string;
  categoryIdentifier: string | null;
  actionIds: string[];
  data: Record<string, unknown>;
};
type ReviewData =
  | { kind: 'review'; proposalId: string }
  | { kind: 'decided'; proposalId: string; outcome: ReviewOutcome };
type AutoAddedData = { kind: 'auto-added'; transactionId: string; count: number };
type NotificationData = ReviewData | AutoAddedData;

type AutoAddedItem = {
  transactionId: string;
  merchant: string | null;
  amountMinor: number;
  currency: string;
  type: string;
};
type AutoAddedDigest = { day: string; items: AutoAddedItem[] };

const FIRST_SHOWN_KEY = 'first-review-alert-shown';
const DIGEST_KEY = 'auto-added-digest';
const storage = createMMKV({ id: 'moni-review-notification' });

let setup: Promise<void> | null = null;

function ensureSetup(): Promise<void> {
  setup ??= (async () => {
    // Money stays off the lock screen (`XA-Notification` 4). Android keeps a channel's first settings.
    await Notifications.setNotificationChannelAsync(HEADS_UP_CHANNEL, {
      name: 'New capture',
      importance: Notifications.AndroidImportance.HIGH,
      lockscreenVisibility: Notifications.AndroidNotificationVisibility.PRIVATE,
    });
    await Notifications.setNotificationChannelAsync(QUIET_CHANNEL, {
      name: 'Captures to review',
      importance: Notifications.AndroidImportance.DEFAULT,
      lockscreenVisibility: Notifications.AndroidNotificationVisibility.PRIVATE,
    });
    await Notifications.setNotificationChannelAsync(WAITING_CHANNEL, {
      name: 'Waiting for review',
      importance: Notifications.AndroidImportance.LOW,
      lockscreenVisibility: Notifications.AndroidNotificationVisibility.PRIVATE,
    });
    await Notifications.setNotificationChannelAsync(AUTO_ADDED_CHANNEL, {
      name: 'Added automatically',
      importance: Notifications.AndroidImportance.LOW,
      lockscreenVisibility: Notifications.AndroidNotificationVisibility.PRIVATE,
    });
    const buttons = (actions: { id: string; title: string }[]) =>
      actions.map((action) => ({
        identifier: action.id,
        buttonTitle: action.title,
        options: { opensAppToForeground: false },
      }));
    await Notifications.setNotificationCategoryAsync(REVIEW_CATEGORY, buttons(REVIEW_ACTIONS));
    await Notifications.setNotificationCategoryAsync(APPROVED_CATEGORY, buttons(APPROVED_ACTIONS));
    await Notifications.setNotificationCategoryAsync(DECIDED_CATEGORY, buttons(DECIDED_ACTIONS));
    await Notifications.setNotificationCategoryAsync(AUTO_ADDED_CATEGORY, buttons(AUTO_ADDED_ACTIONS));
  })().catch((error: unknown) => {
    setup = null;
    throw error;
  });
  return setup;
}

async function present(payload: Payload): Promise<void> {
  await ensureSetup();
  await Notifications.scheduleNotificationAsync({
    identifier: payload.identifier,
    content: {
      title: payload.title,
      subtitle: payload.subtitle ?? undefined,
      body: payload.body,
      color: ACCENT,
      data: payload.data,
      categoryIdentifier: payload.categoryIdentifier ?? undefined,
    },
    trigger: { channelId: payload.channelId },
  });
}

function findProposal(id: string): ProposedTransaction | undefined {
  return listAwaitingReview().find((p) => p.id === id);
}

function shownMerchant(row: Pick<ProposedTransaction, 'userId' | 'merchant' | 'description'>): string | null {
  const aliases = row.userId ? listMerchantAliases(row.userId) : [];
  return merchantName(row.merchant, aliases) ?? row.description ?? null;
}

function amountOf(proposal: ProposedTransaction) {
  return { amountMinor: proposal.amountMinor ?? 0, currency: proposal.currency, type: proposal.type };
}

function categoryOf({ categoryId }: Pick<ProposedTransaction, 'categoryId'>) {
  return getRecordValues<StoredRow<'categories'>>(categories$).find((c) => c.id === categoryId);
}

function seenCount(proposal: ProposedTransaction): number {
  const key = merchantKey(proposal.merchant);
  if (!key || !proposal.categoryId) return 0;
  return getRecordValues<StoredRow<'transactions'>>(transactions$).filter(
    (row) =>
      row.user_id === proposal.userId &&
      row.category_id === proposal.categoryId &&
      merchantKey(row.merchant ?? null) === key,
  ).length;
}

function reviewPayload(proposal: ProposedTransaction, firstAlert: boolean): Payload {
  return buildReviewNotification({
    proposalId: proposal.id,
    bankName: captureBankName(proposal),
    merchant: shownMerchant(proposal),
    ...amountOf(proposal),
    alertText: proposal.notificationBody,
    categoryName: categoryOf(proposal)?.name ?? null,
    seenCount: seenCount(proposal),
    firstAlert,
  });
}

/** The category's budget with `adding` more spent; null when the row is no spending with a category. */
function budgetText(
  row: Pick<ProposedTransaction, 'userId' | 'type' | 'categoryId' | 'currency'>,
  adding: MinorAmount,
): string | null {
  const category = categoryOf(row);
  if (row.type !== 'expense' || !category?.name || !row.userId) return null;
  // With the app killed the finance projection is not built yet.
  if (!Object.keys(financeProjection$.categoriesById.peek()).length) rehydrateFinanceProjection();
  const progress = budgetProgress$(row.userId, deviceZone())
    .peek()
    .find((p) => p.categoryId === category.id && p.currency === row.currency);
  return budgetLine(category.name, progress, adding, row.currency).text;
}

/** Never throws into the pipeline. */
export async function postReviewNotification(proposalId: string): Promise<void> {
  if (Platform.OS !== 'android') return;
  const proposal = findProposal(proposalId);
  if (!proposal) return;
  try {
    const firstAlert = !storage.getBoolean(FIRST_SHOWN_KEY);
    await Notifications.dismissNotificationAsync(WAITING_IDENTIFIER);
    await present(reviewPayload(proposal, firstAlert));
    if (firstAlert) storage.set(FIRST_SHOWN_KEY, true);
  } catch (error) {
    console.warn('[ReviewNotif] not posted:', error instanceof Error ? error.message : error);
  }
}

/**
 * Android badges the app icon only while a notification is shown. Takes down the ones for captures
 * answered in the app, and on the way out puts one up if captures wait with none left. Never throws.
 */
export async function syncWaitingNotification(waiting: readonly string[], leaving: boolean): Promise<void> {
  if (Platform.OS !== 'android') return;
  try {
    let shown = false;
    for (const { request } of await Notifications.getPresentedNotificationsAsync()) {
      const data = request.content.data as NotificationData | undefined;
      if (data?.kind !== 'review') continue;
      if (waiting.includes(data.proposalId)) shown = true;
      // A row that has not loaded yet says nothing about whether it was answered.
      else if (proposedTransactions$[data.proposalId]!.peek()) {
        await Notifications.dismissNotificationAsync(request.identifier);
      }
    }
    if (!waiting.length || shown) await Notifications.dismissNotificationAsync(WAITING_IDENTIFIER);
    else if (leaving) await present(buildWaitingNotification(waiting.length) as Payload);
  } catch (error) {
    console.warn('[ReviewNotif] badge not synced:', error instanceof Error ? error.message : error);
  }
}

const readDigest = () => readJson<AutoAddedDigest | null>(storage, DIGEST_KEY, null);

/** Never throws into the pipeline. */
export async function postAutoAddedNotification(transactionId: string): Promise<void> {
  if (Platform.OS !== 'android') return;
  const row = transactions$[transactionId].peek() as StoredRow<'transactions'> | undefined;
  const added = row && toFinanceTransaction(row);
  if (!added) return;
  try {
    const digest = addToAutoAddedDigest(
      readDigest(),
      {
        transactionId,
        merchant: shownMerchant(added),
        amountMinor: Math.abs(added.amountMinor),
        currency: added.currency,
        type: added.type,
      },
      deviceCalendar.dayKey(new Date()),
    ) as AutoAddedDigest;
    storage.set(DIGEST_KEY, JSON.stringify(digest));
    await present(
      buildAutoAddedDigestNotification({
        digest,
        categoryName: categoryOf(added)?.name ?? null,
        budgetText: budgetText(added, 0 as MinorAmount),
      }),
    );
  } catch (error) {
    console.warn('[AutoAddedNotif] not posted:', error instanceof Error ? error.message : error);
  }
}

async function undoAutoAdded(transactionId: string): Promise<void> {
  await deleteTransaction(transactionId);
  const digest = readDigest();
  if (digest) {
    const items = digest.items.filter((item) => item.transactionId !== transactionId);
    storage.set(DIGEST_KEY, JSON.stringify({ ...digest, items }));
  }
  await Notifications.dismissNotificationAsync(AUTO_ADDED_IDENTIFIER);
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function showDecided(payload: Payload): Promise<void> {
  await present(payload);
  await sleep(APPROVED_MS);
  const shown = await Notifications.getPresentedNotificationsAsync();
  const still = shown.find(
    (n) =>
      n.request.identifier === payload.identifier &&
      (n.request.content.data as ReviewData | undefined)?.kind === 'decided',
  );
  if (still) await Notifications.dismissNotificationAsync(still.request.identifier);
}

async function act(action: string, data: ReviewData): Promise<void> {
  const id = identifierFor(data.proposalId);
  if (data.kind === 'decided') {
    const { outcome } = data;
    if (action === 'similar' && outcome.action === 'approve') {
      const ruled = await dontAskAboutSimilar(outcome);
      await present(
        buildAutoAddedNotification({
          proposalId: data.proposalId,
          merchant: shownMerchant(outcome.proposal),
          ...amountOf(outcome.proposal),
          outcome: ruled,
        }),
      );
      return;
    }
    if (action !== 'undo') return;
    await undo(outcome);
    const restored = findProposal(data.proposalId);
    if (restored) await present(reviewPayload(restored, false));
    return;
  }

  const proposal = findProposal(data.proposalId);
  if (!proposal) {
    await Notifications.dismissNotificationAsync(id);
    return;
  }
  if (action === 'not-mine') {
    const result = await notMine(proposal);
    if (result.status === 'done') {
      await showDecided(buildNotMineNotification({ proposalId: proposal.id, outcome: result.outcome }));
    }
    return;
  }
  if (action !== 'approve') return;

  const wallets = getRecordValues<{ id: string; currency: string | null }>(wallets$);
  // Read before Approve writes, so the capture is not counted twice.
  const budgetAfter = budgetText(proposal, (proposal.amountMinor ?? 0) as MinorAmount);
  const result = await approve(proposal, {
    walletId: resolveInitialWalletId(proposal, wallets, getDefaultWalletId()),
  });
  const shown = { proposalId: proposal.id, merchant: shownMerchant(proposal), ...amountOf(proposal) };
  if (result.status === 'done' && result.outcome.action === 'approve') {
    await showDecided(buildApprovedNotification({ ...shown, budgetText: budgetAfter, outcome: result.outcome }));
    return;
  }
  // Android blocks opening an activity from here, so the notification asks for a tap instead.
  await present(
    buildOpenAppNotification({
      ...shown,
      reason: result.status === 'needsInput' ? 'Pick a wallet in MoniCat' : "Couldn't save. Tap to review",
    }),
  );
}

export async function handleReviewNotificationResponse(
  response: Notifications.NotificationResponse,
): Promise<void> {
  const data = response.notification.request.content.data as NotificationData | undefined;
  if (response.actionIdentifier === Notifications.DEFAULT_ACTION_IDENTIFIER) return;
  if (eveningDataOf(response)) {
    await handleEveningResponse(response);
    return;
  }
  if (data?.kind === 'auto-added') {
    if (response.actionIdentifier !== AUTO_ADDED_ACTIONS[0]!.id) return;
    try {
      await withStore([transactions$], () => undoAutoAdded(data.transactionId));
    } catch (error) {
      console.error('[AutoAddedNotif] Undo failed:', error instanceof Error ? error.message : error);
    }
    return;
  }
  if (!data?.proposalId) return;
  try {
    await withStore([transactions$, proposedTransactions$, autoAddRules$], () =>
      act(response.actionIdentifier, data),
    );
  } catch (error) {
    console.error('[ReviewNotif] action failed:', error instanceof Error ? error.message : error);
  }
}

/** Runs in expo-task-manager's headless task while the app is backgrounded or killed. */
export async function handleReviewNotificationTask(body: { data?: unknown }): Promise<void> {
  const payload = body.data;
  if (payload && typeof payload === 'object' && 'actionIdentifier' in payload) {
    await handleReviewNotificationResponse(payload as Notifications.NotificationResponse);
  }
}

export function isWaitingTap(response: Notifications.NotificationResponse): boolean {
  return (response.notification.request.content.data as { kind?: string } | undefined)?.kind === 'waiting';
}

export function reviewProposalIdOf(response: Notifications.NotificationResponse): string | null {
  const data = response.notification.request.content.data as NotificationData | undefined;
  return data?.kind === 'review' || data?.kind === 'decided' ? data.proposalId : null;
}

export function autoAddedTargetOf(
  response: Notifications.NotificationResponse,
): { transactionId: string; count: number } | null {
  const data = response.notification.request.content.data as NotificationData | undefined;
  return data?.kind === 'auto-added' ? { transactionId: data.transactionId, count: data.count } : null;
}

export function showReviewNotificationsInForeground(): void {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: false,
      shouldSetBadge: false,
    }),
  });
}
