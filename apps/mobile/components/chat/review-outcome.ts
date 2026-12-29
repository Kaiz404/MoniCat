import { router } from 'expo-router';

import type { ReviewOutcome, ReviewResult } from '@/lib/proposals/review-actions';
import { showToast } from '@/lib/toast/toast-store';

/** Null when nothing was decided: Review opens on a capture that needs more, and a toast says what failed. */
export function reviewOutcome(result: ReviewResult, proposalId: string): ReviewOutcome | null {
  if (result.status === 'done') return result.outcome;
  if (result.status === 'needsInput') router.push({ pathname: '/review', params: { id: proposalId } });
  else showToast({ text: result.message, tone: 'removed' });
  return null;
}
