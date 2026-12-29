import { DeviceEventEmitter } from 'react-native';

import { getAll } from '@/lib/ai/processing-queue';
import { PROPOSED_TRANSACTIONS_CHANGED } from '@/lib/proposals/proposed-transactions-events';
import { isAwaitingReview } from '@/lib/supabase/proposed-transactions';

/** `retrying`: the backend could not be reached, and the capture stays queued for Review. */
type ProposalWaitResult = 'ready' | 'error' | 'retrying' | 'timeout';

function progress(proposalId: string): Exclude<ProposalWaitResult, 'timeout'> | null {
  if (isAwaitingReview(proposalId)) return 'ready';
  const item = getAll().find((entry) => entry.id === proposalId);
  if (item?.status === 'error') return 'error';
  return item?.status === 'pending' && (item.attempts ?? 0) > 0 ? 'retrying' : null;
}

export function waitForProposal(
  proposalId: string,
  timeoutMs = 120_000,
): Promise<ProposalWaitResult> {
  return new Promise((resolve) => {
    const deadline = Date.now() + timeoutMs;
    const check = () => {
      const result = progress(proposalId) ?? (Date.now() > deadline ? 'timeout' : null);
      if (!result) return;
      subscription.remove();
      clearInterval(interval);
      resolve(result);
    };
    const subscription = DeviceEventEmitter.addListener(PROPOSED_TRANSACTIONS_CHANGED, check);
    const interval = setInterval(check, 400);
    check();
  });
}
