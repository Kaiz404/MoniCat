import { useValue } from '@legendapp/state/react';
import * as Notifications from 'expo-notifications';
import { router } from 'expo-router';
import { useEffect } from 'react';
import { AppState } from 'react-native';

import {
  autoAddedTargetOf,
  handleReviewNotificationResponse,
  isWaitingTap,
  reviewProposalIdOf,
  showReviewNotificationsInForeground,
  syncWaitingNotification,
} from '@/lib/notifications/review-notification';
import { proposedTransactions$ } from '@/lib/store';
import { listAwaitingReview } from '@/lib/supabase/proposed-transactions';

/** An action tap while Moni is open runs here; with Moni in the background or killed it runs in the task index.js registers. */
export function ReviewNotificationTaps() {
  const response = Notifications.useLastNotificationResponse();

  useEffect(() => {
    showReviewNotificationsInForeground();
  }, []);

  const waiting = useValue(() => {
    proposedTransactions$.get();
    return listAwaitingReview()
      .map((proposal) => proposal.id)
      .join();
  });

  useEffect(() => {
    const ids = waiting ? waiting.split(',') : [];
    void syncWaitingNotification(ids, false);
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'background') void syncWaitingNotification(ids, true);
    });
    return () => subscription.remove();
  }, [waiting]);

  useEffect(() => {
    if (!response) return;
    if (isWaitingTap(response)) {
      Notifications.clearLastNotificationResponse();
      router.push('/review');
      return;
    }
    const added = autoAddedTargetOf(response);
    if (added) {
      Notifications.clearLastNotificationResponse();
      if (response.actionIdentifier !== Notifications.DEFAULT_ACTION_IDENTIFIER) {
        void handleReviewNotificationResponse(response);
      } else if (added.count === 1) {
        router.push({ pathname: '/transaction/[id]', params: { id: added.transactionId } });
      } else {
        router.dismissTo('/activity');
      }
      return;
    }
    const proposalId = reviewProposalIdOf(response);
    if (!proposalId) return;
    Notifications.clearLastNotificationResponse();
    if (response.actionIdentifier === Notifications.DEFAULT_ACTION_IDENTIFIER) {
      router.push({ pathname: '/review', params: { id: proposalId } });
    } else {
      void handleReviewNotificationResponse(response);
    }
  }, [response]);

  return null;
}
