import { randomUUID } from 'expo-crypto';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

import {
  amountsBetween,
  categoryLedger,
  foldSlices,
  guessAmount,
  habitGuesses,
  periodDays,
  totalOf,
  type HabitGuess,
} from '@repo/core';
import { deviceCalendar } from '@/lib/dates/device-calendar';
import { financeProjection$, rehydrateFinanceProjection } from '@/lib/finance/projection';
import { readMainCurrency } from '@/lib/finance/main-currency';
import { transactions$ as financeTransactions$ } from '@/lib/finance/selectors';
import { habitSettings, shownUpDays } from '@/lib/habit/habit';
import { profilePreferences$, transactions$, wallets$ } from '@/lib/store';
import { withStore } from '@/lib/store/headless-sync';
import { getRecordValues } from '@/lib/store/helpers';
import { getUserId } from '@/lib/supabase/client';
import { listAwaitingReview } from '@/lib/supabase/proposed-transactions';
import { listRecurringOverrides } from '@/lib/supabase/recurring-overrides';
import { createTransaction } from '@/lib/supabase/transactions';

import {
  EVENING_ID_PREFIX,
  eveningNotifications,
  manualActions,
  type EveningAction,
  type EveningData,
  type EveningNotification,
} from './evening-plan';
import { ACCENT } from './review-notification.core.js';

export const EVENING_CHANNEL = 'evening';

export function hasLinkedAlerts(): boolean {
  return getRecordValues<{ deleted?: boolean; notification_package: string | null }>(wallets$).some(
    (wallet) => !wallet.deleted && wallet.notification_package,
  );
}

/** Reactive in a selector. Headless code uses `replanEvenings`. */
export function plannedEvenings(userId: string | null, now: Date): EveningNotification[] {
  if (!userId) return [];
  const preferences = profilePreferences$.get();
  const { rhythm, reminderTime } = habitSettings(preferences);
  const currency = readMainCurrency();
  const transactions = financeTransactions$({ userId }).get();
  const categoriesById = financeProjection$.categoriesById.get();
  const ledger = categoryLedger({ now, transactions, currency, calendar: deviceCalendar, categoryIds: Object.keys(categoriesById) });
  const { start, end } = periodDays(ledger, 'today');
  const amounts = amountsBetween(ledger, start, end);
  const top = foldSlices(amounts, 4)[0];
  const waiting = listAwaitingReview();
  const overrides = listRecurringOverrides(userId);
  return eveningNotifications({
    days: shownUpDays(userId),
    rhythm,
    reminderTime,
    now,
    calendar: deviceCalendar,
    linked: hasLinkedAlerts(),
    today: {
      spentMinor: totalOf(amounts),
      currency,
      topCategory: top?.kind === 'category' && top.categoryId ? (categoriesById[top.categoryId]?.name ?? null) : null,
      toReview: waiting.length,
      firstProposalId: waiting[0]?.id ?? null,
    },
    guessesFor: (day) => habitGuesses({ transactions, overrides, day, currency, calendar: deviceCalendar }),
  });
}

async function ensureChannel(): Promise<void> {
  await Notifications.setNotificationChannelAsync(EVENING_CHANNEL, {
    name: 'Evening summary',
    importance: Notifications.AndroidImportance.DEFAULT,
    lockscreenVisibility: Notifications.AndroidNotificationVisibility.PRIVATE,
  });
}

/** Each evening gets its own category, since its guesses name its buttons. */
async function setActions(category: string, actions: readonly EveningAction[]): Promise<void> {
  await Notifications.setNotificationCategoryAsync(
    category,
    actions
      .filter((action) => !action.reply || Platform.OS === 'android')
      .map((action) => ({
        identifier: action.id,
        buttonTitle: action.title,
        options: { opensAppToForeground: action.opens },
        ...(action.reply ? { textInput: { submitButtonTitle: action.reply.submit, placeholder: action.reply.placeholder } } : {}),
      })),
  );
}

function content(notification: Pick<EveningNotification, 'id' | 'title' | 'body' | 'data'>) {
  return {
    title: notification.title,
    body: notification.body,
    color: ACCENT,
    data: notification.data,
    categoryIdentifier: notification.id,
  };
}

let syncing: Promise<void> = Promise.resolve();

export function syncEveningNotifications(wanted: readonly EveningNotification[]): Promise<void> {
  syncing = syncing
    .catch(() => {})
    .then(async () => {
      await ensureChannel();
      const scheduled = await Notifications.getAllScheduledNotificationsAsync();
      for (const request of scheduled)
        if (request.identifier.startsWith(EVENING_ID_PREFIX))
          await Notifications.cancelScheduledNotificationAsync(request.identifier);
      for (const notification of wanted) {
        if (notification.at.getTime() <= Date.now()) continue;
        await setActions(notification.id, notification.actions);
        await Notifications.scheduleNotificationAsync({
          identifier: notification.id,
          content: content(notification),
          trigger: {
            type: Notifications.SchedulableTriggerInputTypes.DATE,
            date: notification.at,
            channelId: EVENING_CHANNEL,
          },
        });
      }
    });
  return syncing;
}

export async function replanEvenings(): Promise<void> {
  // With the app killed the finance projection has not been built yet.
  if (!Object.keys(financeProjection$.categoriesById.peek()).length) rehydrateFinanceProjection();
  await syncEveningNotifications(plannedEvenings(await getUserId(), new Date()));
}

/** Shows the evening again in place, so a tapped guess leaves and the rest stay. */
async function showInPlace(id: string, title: string, body: string, data: EveningData, actions: EveningAction[]) {
  await ensureChannel();
  await setActions(id, actions);
  await Notifications.scheduleNotificationAsync({
    identifier: id,
    content: content({ id, title, body, data }),
    trigger: { channelId: EVENING_CHANNEL },
  });
}

async function addGuess(id: string, data: EveningData, guess: HabitGuess): Promise<void> {
  await createTransaction(
    {
      walletId: guess.walletId,
      amountMinor: guess.amountMinor,
      type: 'expense',
      categoryId: guess.categoryId,
      merchant: guess.label,
      transactionDate: new Date().toISOString(),
    },
    'manual',
  );
  const rest = data.guesses.filter((g) => g.key !== guess.key);
  await showInPlace(
    id,
    `Added ${guess.label}, ${guessAmount(guess)}`,
    rest[0] ? `Anything else? ${rest[0].label}, about ${guessAmount(rest[0])}?` : 'Anything else? Type it here.',
    { ...data, guesses: rest },
    manualActions(rest),
  );
}

async function addTyped(id: string, data: EveningData, text: string): Promise<void> {
  const { enqueue } = await import('@/lib/ai/processing-queue');
  const { processQueue } = await import('@/lib/ai/queue-processor');
  enqueue(
    { id: randomUUID(), type: 'text', text, createdAt: new Date().toISOString(), status: 'pending' },
    'evening_reply',
  );
  await showInPlace(id, 'Got it', `Moni is adding “${text}”.`, { ...data, guesses: [] }, []);
  await processQueue('evening_reply');
}

export function eveningDataOf(response: Notifications.NotificationResponse): EveningData | null {
  const data = response.notification.request.content.data as Partial<EveningData> | undefined;
  return data?.kind === 'evening' ? (data as EveningData) : null;
}

/** No React: with Moni in the background it runs from the task. */
export async function handleEveningResponse(response: Notifications.NotificationResponse): Promise<void> {
  const data = eveningDataOf(response);
  if (!data) return;
  const id = response.notification.request.identifier;
  try {
    if (response.actionIdentifier === 'reply') {
      const text = response.userText?.trim();
      if (text) await addTyped(id, data, text);
      return;
    }
    const guess = data.guesses.find((g) => `guess:${g.key}` === response.actionIdentifier);
    if (guess) await withStore([transactions$], () => addGuess(id, data, guess));
  } catch (error) {
    console.error('[Evening] action failed:', error instanceof Error ? error.message : error);
  }
}

export function runsInPlace(response: Notifications.NotificationResponse): boolean {
  return response.actionIdentifier === 'reply' || response.actionIdentifier.startsWith('guess:');
}
