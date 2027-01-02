import {
  alertKey,
  editedProposal,
  inboxOrder,
  planReview,
  reviewedLately,
  reviewedProposals,
  toProposal,
  type CaptureMark,
  type Planned,
  type ReviewChanges,
  type ReviewDecision,
  type ReviewedProposal,
  type ReviewView,
  type StoredRow,
} from '@repo/core';
import {
  autoAddRules$,
  proposedTransactions$,
  wallets$,
} from '@/lib/store';
import { getRecordValues, hasRow, patchRow } from '@/lib/store/helpers';
import { commit, ledgerView, planContext } from '@/lib/store/writes';
import { getUserId } from '@/lib/supabase/client';
import {
  decimalToMinor,
  minorToDecimal,
  type CreateProposedTransaction,
  type ProposedTransaction,
  type ProposedTransactionSourceType,
  type TransactionSource,
} from '@repo/types';
import { getTransactions } from './transactions';
import { findDuplicate, type DuplicateMatch, type LedgerEntry } from '@/lib/ai/duplicates';
import { institutionOfWallet, moneySideOfWallet } from '@/lib/ai/institutions';
import { transactionAlert, transactionPairing } from '@/lib/transactions/alert';
import {
  getProposalLocationSnapshot,
  clearProposalLocationSnapshot,
} from '@/lib/ai/proposal-location-cache';
import { emitProposedTransactionsChanged } from '@/lib/proposals/proposed-transactions-events';
import { placeForCapture } from '@/lib/supabase/place-memories';
import { markCaptureStatus } from '@/lib/notifications/capture-status';

export type ProposedTransactionRow = StoredRow<'proposed_transactions'>;

const TRANSACTION_SOURCE_BY_PROPOSAL_SOURCE: Record<
  ProposedTransactionSourceType,
  TransactionSource
> = {
  notification: 'notification',
  text: 'moni',
  image: 'camera',
};

export function proposalSource(sourceType: ProposedTransactionSourceType): TransactionSource {
  return TRANSACTION_SOURCE_BY_PROPOSAL_SOURCE[sourceType];
}

const DAY_MS = 86_400_000;
const REVIEW_RETENTION_DAYS = 90;

function isReviewableRow(row: ProposedTransactionRow): boolean {
  if (row.amount == null || !row.type) return false;
  try {
    return decimalToMinor(row.amount) > 0;
  } catch {
    return false;
  }
}

function readProposals(rows = getRecordValues<ProposedTransactionRow>(proposedTransactions$)): ProposedTransaction[] {
  return rows.filter(isReviewableRow).flatMap((row) => toProposal(row) ?? []);
}

/** Any other status reads as pending, as `toProposal` reads it. */
function isReviewed(row: ProposedTransactionRow): boolean {
  return row.status === 'approved' || row.status === 'rejected';
}

/** Skips 90 days of decided captures before adapting them. Safe in a reactive selector. */
export function listAwaitingReview(): ProposedTransaction[] {
  const rows = getRecordValues<ProposedTransactionRow>(proposedTransactions$);
  return inboxOrder(readProposals(rows.filter((row) => !isReviewed(row))));
}

export function isOpenProposal(id: string): boolean {
  if (!hasRow(proposedTransactions$, id)) return false;
  const row = proposedTransactions$[id].peek() as ProposedTransactionRow;
  return !isReviewed(row) && toProposal(row) !== null;
}

/** An open capture that reads as money, so Review and the chat draft card can show it. */
export function isAwaitingReview(id: string): boolean {
  return isOpenProposal(id) && isReviewableRow(proposedTransactions$[id].peek() as ProposedTransactionRow);
}

/** Safe in a reactive selector. */
export function listRecentlyReviewed(now = new Date()): ReviewedProposal[] {
  return reviewedLately(readProposals(), now);
}

/** Decided captures are kept 90 days. Safe in a reactive selector. */
export function listReviewed(): ReviewedProposal[] {
  return reviewedProposals(readProposals());
}

export function pruneReviewHistory(now = new Date()): number {
  const before = now.getTime() - REVIEW_RETENTION_DAYS * DAY_MS;
  const old = reviewedProposals(readProposals()).filter(
    (proposal) => Date.parse(proposal.reviewedAt) < before,
  );
  for (const proposal of old) softDelete(proposal.id);
  return old.length;
}

/** Image-upload races leave stub rows with no amount or type. */
export async function pruneIncompleteProposals(): Promise<void> {
  for (const row of getRecordValues<ProposedTransactionRow>(proposedTransactions$)) {
    if (!isReviewableRow(row)) softDelete(row.id);
  }
}

export function proposalExists(id: string): boolean {
  return hasRow(proposedTransactions$, id);
}

export async function createProposedTransaction(
  data: CreateProposedTransaction,
  id: string,
): Promise<void> {
  const userId = await getUserId();
  if (!userId) throw new Error('User ID required');

  proposedTransactions$[id].set({
    id,
    user_id: userId,
    source_type: data.sourceType ?? 'notification',
    source_app: data.sourceApp ?? null,
    source_text: data.sourceText ?? null,
    source_image_uri: data.sourceImageUri ?? null,
    notification_title: data.notificationTitle ?? null,
    notification_body: data.notificationBody ?? null,
    notification_received_at: data.notificationReceivedAt ?? null,
    notification_key: data.notificationKey ?? null,
    ai_reasoning: data.aiReasoning ?? null,
    ai_confidence: data.aiConfidence ?? null,
    wallet_id: data.walletId ?? null,
    wallet_hint: data.walletHint ?? null,
    transfer_to_wallet_id: data.transferToWalletId ?? null,
    transfer_to_wallet_hint: data.transferToWalletHint ?? null,
    amount: data.amountMinor == null ? null : minorToDecimal(data.amountMinor),
    currency: data.currency ?? 'USD',
    type: data.type ?? null,
    description: data.description ?? null,
    merchant: data.merchant ?? null,
    category_id: data.categoryId ?? null,
    category_hint: data.categoryHint ?? null,
    transaction_date: data.transactionDate ?? null,
    status: data.status ?? 'pending',
    ...(data.receipt ? { receipt: data.receipt } : {}),
    deleted: false,
  });

  emitProposedTransactionsChanged();
}

export function reviewView(): ReviewView {
  const { walletsById, transactionsById } = ledgerView();
  return {
    walletsById,
    transactionsById,
    autoAddRules: getRecordValues<StoredRow<'auto_add_rules'>>(autoAddRules$),
  };
}

export function markCaptures(marks: readonly CaptureMark[]): void {
  for (const { captureId, status, transactionId, pairedProposalId } of marks) {
    if (pairedProposalId) markCaptureStatus(captureId, status, transactionId, pairedProposalId);
    else if (transactionId) markCaptureStatus(captureId, status, transactionId);
    else markCaptureStatus(captureId, status);
  }
}

export async function planDecision(
  proposal: ProposedTransaction,
  decision: ReviewDecision,
): Promise<Planned<ReviewChanges>> {
  const ctx = await planContext();
  const at = decision.kind === 'approve' ? getProposalLocationSnapshot(proposal.id) : null;
  const placed: ReviewDecision =
    decision.kind === 'approve' && at && decision.place === undefined
      ? { ...decision, place: { saved: placeForCapture(ctx.userId, editedProposal(proposal, decision.edits ?? {}), at), phone: at } }
      : decision;
  return planReview(proposal, placed, reviewView(), ctx);
}

export function applyReview(proposalId: string, plan: Planned<ReviewChanges>): ReviewChanges {
  const changes = commit(plan);
  markCaptures(changes.captureMarks);
  emitProposedTransactionsChanged();
  return changes;
}

export async function commitReview(
  proposal: ProposedTransaction,
  decision: ReviewDecision,
): Promise<ReviewChanges> {
  return applyReview(proposal.id, await planDecision(proposal, decision));
}

export async function updateProposalImageUri(id: string, path: string): Promise<boolean> {
  // Image uploads can finish before extraction creates the proposal row — skip until then.
  if (!hasRow(proposedTransactions$, id)) return false;

  patchRow(proposedTransactions$, id, {
    source_image_uri: path,
    updated_at: new Date().toISOString(),
  });
  emitProposedTransactionsChanged();
  return true;
}

export function retireProposal(id: string): void {
  if (hasRow(proposedTransactions$, id)) softDelete(id);
}

function softDelete(id: string): void {
  proposedTransactions$[id].delete();
  clearProposalLocationSnapshot(id);
  emitProposedTransactionsChanged();
}

type WalletFacts = Pick<LedgerEntry, 'side' | 'institutionId'>;

function readWalletFacts(): Map<string, WalletFacts> {
  return new Map(
    getRecordValues<StoredRow<'wallets'>>(wallets$).map((row) => {
      const wallet = { ...row, notificationPackage: row.notification_package ?? null };
      return [row.id, { side: moneySideOfWallet(wallet), institutionId: institutionOfWallet(wallet)?.id ?? null }];
    }),
  );
}

type Payment = Omit<LedgerEntry, 'side' | 'institutionId' | 'transferToInstitutionId'>;

function ledgerEntry(payment: Payment, wallets: ReadonlyMap<string, WalletFacts>): LedgerEntry {
  const from = wallets.get(payment.walletId ?? '');
  const to = wallets.get(payment.transferToWalletId ?? '');
  return {
    ...payment,
    side: from?.side ?? null,
    institutionId: from?.institutionId ?? null,
    transferToInstitutionId: to?.institutionId ?? null,
  };
}

function proposalPayment(
  id: string,
  proposal: CreateProposedTransaction & Pick<Partial<ProposedTransaction>, 'pairing'>,
): Payment {
  return {
    id,
    kind: 'proposal',
    type: proposal.type ?? null,
    walletId: proposal.walletId ?? null,
    transferToWalletId: proposal.transferToWalletId ?? null,
    currency: (proposal.currency ?? 'USD').toUpperCase(),
    amountMinor: proposal.amountMinor ?? null,
    merchant: proposal.merchant ?? null,
    categoryId: proposal.categoryId ?? null,
    at: proposal.transactionDate ?? '',
    fromAlert: proposal.sourceType === 'notification',
    alertKey: proposal.sourceType === 'notification' ? alertKey(proposal) : null,
    paired: !!proposal.pairing,
  };
}

export async function getLedgerEntries(wallets = readWalletFacts()): Promise<LedgerEntry[]> {
  const transactions = await getTransactions();
  const payments: Payment[] = [
    ...transactions
      .filter((t) => !t.debtActivityId && !t.analysisExcluded)
      .map((t): Payment => ({
        id: t.id,
        kind: 'transaction',
        type: t.type,
        walletId: t.walletId || null,
        transferToWalletId: t.transferToWalletId ?? null,
        currency: t.currency,
        amountMinor: t.amountMinor,
        merchant: t.merchant,
        categoryId: t.categoryId,
        at: t.transactionDate,
        fromAlert: t.metadata.source === 'notification',
        alertKey: transactionAlert(t.metadata)?.key ?? null,
        paired: !!transactionPairing(t.metadata),
      })),
    ...listAwaitingReview().map((p) => proposalPayment(p.id, p)),
  ];
  return payments.map((payment) => ledgerEntry(payment, wallets));
}

export async function findProposalDuplicate(
  id: string,
  proposal: CreateProposedTransaction,
): Promise<DuplicateMatch | null> {
  const wallets = readWalletFacts();
  return findDuplicate(ledgerEntry(proposalPayment(id, proposal), wallets), await getLedgerEntries(wallets));
}
