import { canonicalNotificationPackage } from '@/lib/notifications/notification-package-aliases';

export type CaptureRanIn = 'headless' | 'app' | 'evening_reply';

let appMounted = false;

/**
 * index.js runs in the app's runtime and in the one Android starts for a headless task; only the
 * app's draws a screen.
 */
export function markAppMounted(): () => void {
  appMounted = true;
  // The activity can close while the process lives on; work after that runs with no screen.
  return () => {
    appMounted = false;
  };
}

export function currentRuntime(): CaptureRanIn {
  return appMounted ? 'app' : 'headless';
}

/** The AI's own reason is free text that can quote the alert, so only fixed names leave the phone. */
export type CaptureFailure =
  | 'gave_up'
  | 'prefilter'
  | 'no_wallet'
  | 'redelivered'
  | 'empty'
  | 'one_time_code'
  | 'no_amount'
  | 'not_a_transaction'
  | 'other';

export type CaptureOutcome =
  | 'added'
  | 'auto_added'
  | 'same_payment'
  | 'waiting_for_review'
  | `failed:${CaptureFailure}`;

const FAILURE_BY_REASON: Record<string, CaptureFailure> = {
  'Failed deterministic prefilter': 'prefilter',
  'No wallet linked to notification app': 'no_wallet',
  'Redelivered notification': 'redelivered',
  'Empty notification': 'empty',
  'One-time code, not a transaction': 'one_time_code',
  'Notification classified as transaction but no amount extracted': 'no_amount',
  'Not a financial transaction': 'not_a_transaction',
};

export function captureOutcome(result: {
  created: boolean;
  reason: string;
  proposalId?: string;
  transactionId?: string;
  paired?: boolean;
}): CaptureOutcome {
  if (!result.created) return `failed:${FAILURE_BY_REASON[result.reason] ?? 'other'}`;
  if (result.paired) return 'same_payment';
  if (result.transactionId) return 'auto_added';
  if (result.proposalId) return 'waiting_for_review';
  return 'added';
}

export type CaptureSpan = {
  startMs: number;
  endMs: number;
  attributes: {
    outcome: CaptureOutcome;
    bank_package: string;
    ran_in: CaptureRanIn;
    total_ms: number;
    queue_wait_ms?: number;
    ai_read_ms?: number;
  };
};

/** Carries nothing of the alert's text, amount or merchant. */
export function captureSpan(input: {
  receivedAt: string;
  packageName: string;
  outcome: CaptureOutcome;
  ranIn: CaptureRanIn;
  settledAt: number;
  /** Absent when the alert gave up before a final attempt. */
  attemptStartedAt?: number;
  aiReadMs?: number;
}): CaptureSpan {
  const received = Date.parse(input.receivedAt);
  const startMs = Number.isFinite(received) ? Math.min(received, input.settledAt) : input.settledAt;
  return {
    startMs,
    endMs: input.settledAt,
    attributes: {
      outcome: input.outcome,
      bank_package: canonicalNotificationPackage(input.packageName),
      ran_in: input.ranIn,
      total_ms: input.settledAt - startMs,
      ...(input.attemptStartedAt !== undefined
        ? { queue_wait_ms: Math.max(0, input.attemptStartedAt - startMs) }
        : {}),
      ...(input.aiReadMs !== undefined ? { ai_read_ms: input.aiReadMs } : {}),
    },
  };
}
