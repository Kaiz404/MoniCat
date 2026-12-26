import type { ProposedTransaction, TransactionType } from '@repo/types';

import type { DuplicateMatch } from '@/lib/ai/duplicates';
import {
  editedProposal,
  merchantKey,
  planNotATransfer,
  planReopen,
  planSimilarRule,
  type AttachedReceipt,
  type RejectedProposal,
  type ReviewChanges,
  type ReviewEdits as EditsOnCapture,
  type StoredRow,
} from '@repo/core';
import { getProposalLocationSnapshot, saveProposalLocationSnapshot } from '@/lib/ai/proposal-location-cache';
import type { LocationSnapshot } from '@/lib/location/location-snapshot';
import type { PlacePick } from '@/lib/capture/entry-place';
import type { CapturePlace } from '@/lib/proposals/capture-place';
import { pairCapture, toAbsorbedCapture, undoPairing } from '@/lib/proposals/pairing';
import { emitProposedTransactionsChanged } from '@/lib/proposals/proposed-transactions-events';
import { keepProposalReceipt, returnProposalReceipt } from '@/lib/receipts/upload-queue';
import { proposedTransactions$ } from '@/lib/store';
import { hasRow } from '@/lib/store/helpers';
import { commit, planContext } from '@/lib/store/writes';
import { rememberPlace } from '@/lib/supabase/place-memories';
import {
  applyReview,
  findProposalDuplicate,
  isOpenProposal,
  markCaptures,
  planDecision,
  reviewView,
} from '@/lib/supabase/proposed-transactions';

/** An undefined field keeps the proposal's value; `walletId: null` means no wallet is picked yet. */
export type ReviewEdits = EditsOnCapture & {
  similar?: boolean;
  place?: PlacePick;
};

export type ProposalRowSnapshot = StoredRow<'proposed_transactions'>;

/** Plain JSON, so a notification can carry it. */
export type ReviewOutcome =
  | {
      action: 'approve';
      proposal: ProposedTransaction;
      row: ProposalRowSnapshot;
      transactionId: string;
      rule: ReviewChanges['rule'];
    }
  | { action: 'notMine'; proposal: ProposedTransaction; row: ProposalRowSnapshot }
  | { action: 'attach'; proposal: ProposedTransaction; row: ProposalRowSnapshot; attached: AttachedReceipt }
  | { action: 'pair'; proposal: ProposedTransaction; spot: LocationSnapshot | null };

export type ReviewField = 'wallet' | 'destination';

export type ReviewResult =
  | { status: 'done'; outcome: ReviewOutcome }
  | { status: 'needsInput'; field: ReviewField }
  | { status: 'error'; message: string };

/** Null once it has a decision: the guard against deciding twice. */
function openRow(id: string): ProposalRowSnapshot | null {
  if (!isOpenProposal(id)) return null;
  return { ...(proposedTransactions$[id].peek() as ProposalRowSnapshot) };
}

function messageOf(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback;
}

export function reviewType(
  proposal: ProposedTransaction,
  edits: ReviewEdits,
): TransactionType | null {
  return edits.type ?? proposal.type;
}

/** `place: null` is No place; left out, the phone's spot is saved. */
export async function approve(
  proposal: ProposedTransaction,
  edits: ReviewEdits = {},
  place?: CapturePlace | null,
): Promise<ReviewResult> {
  const { similar, place: _pick, ...changes } = edits;
  const row = openRow(proposal.id);
  const spot = getProposalLocationSnapshot(proposal.id);
  const plan = await planDecision(proposal, {
    kind: 'approve',
    edits: changes,
    similar,
    ...(place === undefined ? {} : { place: place && { saved: place.saved, phone: spot } }),
  });
  if (plan.kind === 'needsInput') return { status: 'needsInput', field: plan.field };
  if (plan.kind === 'error') return { status: 'error', message: plan.message };
  if (!row) return { status: 'error', message: 'This capture was already reviewed.' };
  try {
    const { transactionId, rule } = applyReview(proposal.id, plan);
    const next = editedProposal(proposal, changes);
    keepProposalReceipt(next, transactionId!);
    if (place?.from === 'picked' && spot && next.type !== 'transfer') {
      void rememberPlace({ merchantKey: merchantKey(proposal.merchant), spot, place: place.saved }).catch((error) =>
        console.warn('[review] place not remembered:', messageOf(error, 'unknown')),
      );
    }
    return {
      status: 'done',
      outcome: { action: 'approve', proposal: next, row, transactionId: transactionId!, rule },
    };
  } catch (error) {
    return { status: 'error', message: messageOf(error, "Couldn't save. Try again.") };
  }
}

type ApprovedOutcome = Extract<ReviewOutcome, { action: 'approve' }>;

export async function dontAskAboutSimilar(outcome: ApprovedOutcome): Promise<ApprovedOutcome> {
  if (outcome.rule) return outcome;
  try {
    const rule = commit(planSimilarRule(outcome.proposal, {}, reviewView(), await planContext()));
    return { ...outcome, rule };
  } catch (error) {
    console.warn('[review] auto-add rule not saved:', messageOf(error, 'unknown'));
    return outcome;
  }
}

export async function notMine(proposal: ProposedTransaction): Promise<ReviewResult> {
  const row = openRow(proposal.id);
  if (!row) return { status: 'error', message: 'This capture was already reviewed.' };
  try {
    applyReview(proposal.id, await planDecision(proposal, { kind: 'notMine' }));
    return { status: 'done', outcome: { action: 'notMine', proposal, row } };
  } catch (error) {
    return { status: 'error', message: messageOf(error, "Couldn't save. Try again.") };
  }
}

export async function attachReceipt(proposal: ProposedTransaction, transactionId: string): Promise<ReviewResult> {
  const row = openRow(proposal.id);
  if (!row) return { status: 'error', message: 'This capture was already reviewed.' };
  const plan = await planDecision(proposal, { kind: 'attach', transactionId });
  if (plan.kind === 'needsInput') return { status: 'needsInput', field: plan.field };
  if (plan.kind === 'error') return { status: 'error', message: plan.message };
  try {
    const { attached } = applyReview(proposal.id, plan);
    if (!attached) return { status: 'error', message: "Couldn't save. Try again." };
    if (!attached.receiptImageUrl) keepProposalReceipt(proposal, attached.transactionId);
    return { status: 'done', outcome: { action: 'attach', proposal, row, attached } };
  } catch (error) {
    return { status: 'error', message: messageOf(error, "Couldn't save. Try again.") };
  }
}

export async function samePayment(
  proposal: ProposedTransaction,
  edits: ReviewEdits,
  match: DuplicateMatch,
): Promise<ReviewResult> {
  if (!openRow(proposal.id)) {
    return { status: 'error', message: 'This capture was already reviewed.' };
  }
  // Pairing deletes the capture's row, and its spot with it.
  const spot = getProposalLocationSnapshot(proposal.id);
  try {
    await pairCapture(toAbsorbedCapture(editedProposal(proposal, edits)), match);
    return { status: 'done', outcome: { action: 'pair', proposal, spot } };
  } catch (error) {
    return { status: 'error', message: messageOf(error, "Couldn't save. Try again.") };
  }
}

export function notATransfer(proposal: ProposedTransaction): void {
  commit(planNotATransfer(proposal, { now: new Date().toISOString() }));
  emitProposedTransactionsChanged();
}

function reopen(row: ProposalRowSnapshot, changes: Pick<ReviewChanges, 'transactionId' | 'rule' | 'attached'>): void {
  const plan = planReopen(row, changes, hasRow(proposedTransactions$, row.id), { now: new Date().toISOString() });
  markCaptures(commit(plan).captureMarks);
  emitProposedTransactionsChanged();
}

export function moveBackToReview(proposal: RejectedProposal): void {
  const row = proposedTransactions$[proposal.id].peek() as ProposalRowSnapshot | undefined;
  if (row) reopen(row, { transactionId: null, rule: null });
}

/** Every write sets values, so running it twice converges. */
export async function undo(outcome: ReviewOutcome): Promise<void> {
  switch (outcome.action) {
    case 'approve':
      reopen(outcome.row, { transactionId: outcome.transactionId, rule: outcome.rule });
      returnProposalReceipt(outcome.proposal, outcome.transactionId);
      return;
    case 'notMine':
      reopen(outcome.row, { transactionId: null, rule: null });
      return;
    case 'attach':
      reopen(outcome.row, { transactionId: null, rule: null, attached: outcome.attached });
      returnProposalReceipt(outcome.proposal, outcome.attached.transactionId);
      return;
    case 'pair':
      if (outcome.spot) saveProposalLocationSnapshot(outcome.proposal.id, outcome.spot);
      await undoPairing(outcome.proposal.id);
      return;
  }
}

export function duplicateOf(proposal: ProposedTransaction): Promise<DuplicateMatch | null> {
  return findProposalDuplicate(proposal.id, proposal);
}
