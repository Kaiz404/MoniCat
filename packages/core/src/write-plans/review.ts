import {
  capturePairingSchema,
  transactionAlertSchema,
  type CapturedNotificationStatus,
  type MinorAmount,
  type ProposedTransaction,
  type ProposedTransactionSourceType,
  type TransactionAlert,
  type TransactionSource,
  type TransactionType,
} from '@repo/types';

import { compareKeys } from '../collections';
import { isFiled } from '../ledger';
import { receiptPath } from '../receipts';
import { merchantKey } from '../read-model/merchants';
import type { LatLng } from '../read-model/places';
import type { FinanceTransaction } from '../read-model/types';
import { placeColumns, type SavedPlace } from './place-columns';
import { checkTransfer, planReceiptDetails, planTransaction } from './transactions';
import {
  planned,
  refused,
  type LedgerView,
  type PlanContext,
  type Planned,
  type RowWrites,
  type StoredRow,
} from './types';

/** Filed this many times, a merchant is "Usual for you"; fewer, "Seen before". */
export const USUAL_AFTER = 3;

export type Familiarity = 'usual' | 'seen' | null;

const SOURCE: Record<ProposedTransactionSourceType, TransactionSource> = {
  notification: 'notification',
  text: 'moni',
  image: 'camera',
};

export function timesFiled(
  proposal: Pick<ProposedTransaction, 'merchant' | 'type' | 'currency'>,
  transactions: readonly FinanceTransaction[],
): number {
  const key = merchantKey(proposal.merchant);
  if (!key || (proposal.type !== 'expense' && proposal.type !== 'income')) return 0;
  return transactions.filter(
    (transaction) =>
      transaction.type === proposal.type &&
      transaction.currency === proposal.currency &&
      isFiled(transaction) &&
      merchantKey(transaction.merchant) === key,
  ).length;
}

export function familiarity(times: number): Familiarity {
  return times >= USUAL_AFTER ? 'usual' : times >= 1 ? 'seen' : null;
}

export function usualCaptures<P extends ProposedTransaction>(
  proposals: readonly P[],
  transactions: readonly FinanceTransaction[],
): P[] {
  return proposals.filter(
    (proposal) =>
      proposal.walletId !== null &&
      proposal.categoryId !== null &&
      proposal.amountMinor !== null &&
      proposal.type !== 'transfer' &&
      familiarity(timesFiled(proposal, transactions)) === 'usual',
  );
}

export type AlertDelivery = Pick<ProposedTransaction, 'sourceApp' | 'notificationTitle' | 'notificationBody' | 'notificationReceivedAt'>;

/**
 * Which delivery of which alert: a redelivered notification repeats all four parts, because
 * `notificationReceivedAt` is Android's post time. Two real payments differ at least in that.
 */
export function alertKey(alert: AlertDelivery): string {
  return JSON.stringify([
    alert.sourceApp ?? '',
    alert.notificationTitle ?? '',
    alert.notificationBody ?? '',
    // Postgres hands the timestamp back in another format, so compare the instant.
    alert.notificationReceivedAt ? Date.parse(alert.notificationReceivedAt) : null,
  ]);
}

/**
 * MAE has posted one payment's alert again up to 14 hours later, each time with a new post time. Short
 * of a day, so a daily payment made a little earlier than yesterday's still counts as another one.
 */
const REPEATED_ALERT_MS = 20 * 60 * 60_000;

function parseAlertKey(key: string): { words: string; body: unknown; at: unknown } | null {
  try {
    const parts: unknown = JSON.parse(key);
    if (!Array.isArray(parts)) return null;
    const [app, title, body, at] = parts as unknown[];
    return { words: JSON.stringify([app, title, body]), body, at };
  } catch {
    return null;
  }
}

/** Whether two `alertKey`s say the same words close enough together to be one payment told twice. */
export function repeatsAlert(a: string, b: string): boolean {
  const first = parseAlertKey(a);
  const second = parseAlertKey(b);
  if (!first?.body || first.words !== second?.words) return false;
  return (
    typeof first.at === 'number' &&
    typeof second.at === 'number' &&
    Math.abs(first.at - second.at) <= REPEATED_ALERT_MS
  );
}

export function captureAlert(
  proposal: AlertDelivery & Pick<ProposedTransaction, 'sourceType' | 'amountMinor' | 'currency' | 'notificationKey'>,
  captureId?: string,
): TransactionAlert | undefined {
  if (proposal.sourceType !== 'notification') return undefined;
  const parsed = transactionAlertSchema.safeParse({
    text: proposal.notificationBody?.trim().slice(0, 1000),
    amountMinor: proposal.amountMinor,
    currency: proposal.currency,
    key: alertKey(proposal),
    notificationKey: proposal.notificationKey ?? undefined,
    captureId,
  });
  return parsed.success ? parsed.data : undefined;
}

export function planCaptureWallet(
  proposalId: string,
  walletId: string,
  view: Pick<LedgerView, 'walletsById'>,
  ctx: Pick<PlanContext, 'now'>,
): Planned<null> {
  if (!view.walletsById[walletId]) return refused('Wallet not found');
  return planned({ patch: [{ table: 'proposed_transactions', id: proposalId, patch: { wallet_id: walletId, updated_at: ctx.now } }] }, null);
}

/**
 * What the user changed on a capture before deciding. A field left undefined keeps the proposal's
 * value; `walletId: null` means no wallet is picked yet.
 */
export type ReviewEdits = {
  amountMinor?: MinorAmount;
  /** The user's own name for this payment; null shows its merchant. A transfer has none. */
  title?: string | null;
  merchant?: string;
  categoryId?: string | null;
  walletId?: string | null;
  transferToWalletId?: string | null;
  type?: TransactionType;
};

export function editedProposal<P extends ProposedTransaction>(proposal: P, edits: ReviewEdits): P {
  const type = edits.type ?? proposal.type;
  const transfer = type === 'transfer';
  const merchant = edits.merchant === undefined ? proposal.merchant : edits.merchant.trim() || null;
  return {
    ...proposal,
    type,
    amountMinor: edits.amountMinor ?? proposal.amountMinor,
    merchant: transfer ? null : merchant,
    categoryId: transfer ? null : edits.categoryId === undefined ? proposal.categoryId : edits.categoryId,
    walletId: edits.walletId === undefined ? proposal.walletId : edits.walletId,
    transferToWalletId: !transfer
      ? null
      : edits.transferToWalletId === undefined
        ? proposal.transferToWalletId
        : edits.transferToWalletId,
  };
}

/**
 * A category belongs to one type, so it goes; going back to the type Moni read brings back the
 * category it read with it.
 */
export function retypeEdits(proposal: Pick<ProposedTransaction, 'type'>, next: TransactionType): ReviewEdits {
  return next === proposal.type ? { type: undefined, categoryId: undefined } : { type: next, categoryId: null };
}

/**
 * A decision on one capture: Approve or Not mine, or, for a scanned receipt that matches
 * a payment already in the ledger, Attach: its lines go on that payment and no second spend is added.
 * `similar` is "Don't ask about similar"; `automatically` marks a capture Moni completed
 * without asking.
 */
export type ReviewDecision =
  | {
      kind: 'approve';
      edits?: ReviewEdits;
      similar?: boolean;
      automatically?: boolean;
      /**
       * The place saved with the payment, and where the phone was when the capture arrived, which only
       * the phone knows. A Google place is saved as Type it saves one (`placeColumns`).
       */
      place?: { saved: SavedPlace; phone: LatLng | null } | null;
    }
  | { kind: 'notMine' }
  | { kind: 'attach'; transactionId: string };

/**
 * A status for an entry in the phone's capture log, which lives on the device. The web has no log
 * and ignores these; the phone's adapter writes each one.
 */
export type CaptureMark = {
  captureId: string;
  status: CapturedNotificationStatus;
  transactionId?: string;
  pairedProposalId?: string;
};

/** A payment's receipt columns before an Attach changed them. */
export type AttachedReceipt = { transactionId: string; metadata: Record<string, unknown>; receiptImageUrl: string | null };

/** What a decision did, plain JSON so a notification's Undo can carry it. */
export type ReviewChanges = {
  decision: ReviewDecision['kind'];
  transactionId: string | null;
  /** The payment an Attach put the receipt on, as it was before, for Undo. */
  attached?: AttachedReceipt;
  rule: { id: string; created: boolean } | null;
  captureMarks: CaptureMark[];
};

export type ReviewView = Pick<LedgerView, 'walletsById' | 'transactionsById'> & {
  autoAddRules: readonly StoredRow<'auto_add_rules'>[];
};

function closeMarks(proposal: ProposedTransaction, status: 'added' | 'auto_added' | 'ignored', transactionId: string | null): CaptureMark[] {
  const marks: CaptureMark[] = [];
  const linked = transactionId ? { transactionId } : {};
  // A notification's capture is stored under the id of its capture log entry.
  if (proposal.sourceType === 'notification') marks.push({ captureId: proposal.id, status, ...linked });
  const absorbed = proposal.pairing?.absorbed;
  if (absorbed?.sourceType === 'notification') {
    marks.push({ captureId: absorbed.id, status: status === 'ignored' ? 'ignored' : 'same_payment', ...linked });
  }
  return marks;
}

function closeCapture(id: string, status: 'approved' | 'rejected', transactionId: string | null, ctx: PlanContext): Partial<RowWrites> {
  return {
    patch: [
      {
        table: 'proposed_transactions',
        id,
        patch: { status, reviewed_at: ctx.now, transaction_id: transactionId, updated_at: ctx.now },
      },
    ],
  };
}

export type SimilarRule = { merchantKey: string; sourceApp: string; walletId: string; categoryId: string };

/**
 * The rule "Don't ask about similar" saves: this app's alerts from this merchant go straight to this
 * category and wallet. Only a bank alert with a merchant, a wallet and a category makes one, and never
 * a retyped capture: a rule has no type, so it would file the next alert under the misread one. It goes
 * by the merchant as the alert wrote it, because the next alert writes it that way whatever it is renamed.
 */
export function similarRule(proposal: ProposedTransaction, edits: ReviewEdits = {}): SimilarRule | null {
  const next = editedProposal(proposal, edits);
  const key = merchantKey(proposal.merchant);
  if (edits.type !== undefined || next.sourceType !== 'notification' || !next.sourceApp || !key) return null;
  if (!next.walletId || !next.categoryId || next.type === 'transfer') return null;
  return { merchantKey: key, sourceApp: next.sourceApp, walletId: next.walletId, categoryId: next.categoryId };
}

/** The live rule for this app and merchant: a device offline can write a second, so the newest wins. */
function liveRule(rule: SimilarRule, rules: readonly StoredRow<'auto_add_rules'>[], userId: string) {
  return rules
    .filter((row) => !row.deleted && row.user_id === userId && row.source_app === rule.sourceApp && row.merchant_key === rule.merchantKey)
    .sort((a, b) => compareKeys(b.updated_at ?? '', a.updated_at ?? ''))[0];
}

export function planSimilarRule(
  proposal: ProposedTransaction,
  edits: ReviewEdits,
  view: ReviewView,
  ctx: PlanContext,
): Planned<ReviewChanges['rule']> {
  const rule = similarRule(proposal, edits);
  if (!rule) return planned({}, null);
  const fields = { merchant_key: rule.merchantKey, source_app: rule.sourceApp, wallet_id: rule.walletId, category_id: rule.categoryId };
  const live = liveRule(rule, view.autoAddRules, ctx.userId);
  if (live) {
    return planned({ patch: [{ table: 'auto_add_rules', id: live.id, patch: { ...fields, updated_at: ctx.now } }] }, { id: live.id, created: false });
  }
  const id = ctx.newId();
  return planned({ insert: [{ table: 'auto_add_rules', row: { id, user_id: ctx.userId, ...fields, deleted: false } }] }, { id, created: true });
}

function approve(
  proposal: ProposedTransaction,
  decision: Extract<ReviewDecision, { kind: 'approve' }>,
  view: ReviewView,
  ctx: PlanContext,
): Planned<ReviewChanges> {
  const next = editedProposal(proposal, decision.edits ?? {});
  if (!next.walletId) return { kind: 'needsInput', field: 'wallet' };
  if (!next.type) return refused('Pick a type first.');
  if (next.type === 'transfer') {
    const problem = checkTransfer(view, next.walletId, next.transferToWalletId);
    if (problem) return problem;
  }
  if (!next.amountMinor || next.amountMinor <= 0) return refused('Enter an amount above zero.');
  // The alert is the bank's own words, so it is read from the capture before any edit.
  const alert = captureAlert(proposal, proposal.id);
  const title = next.type === 'transfer' ? undefined : decision.edits?.title?.trim();
  const row = planTransaction(
    {
      walletId: next.walletId,
      amountMinor: next.amountMinor,
      type: next.type,
      transferToWalletId: next.type === 'transfer' ? next.transferToWalletId : null,
      categoryId: next.categoryId,
      description: next.description,
      merchant: next.merchant,
      transactionDate: next.transactionDate ?? ctx.now,
      ...(decision.place
        ? placeColumns(decision.place.saved, { phone: decision.place.phone, note: decision.place.saved.name ?? '' })
        : {}),
      metadata: {
        ...(title ? { title } : {}),
        ...(alert ? { alert } : {}),
        ...(next.pairing ? { pairing: next.pairing } : {}),
        ...(next.receipt ? { receipt: next.receipt } : {}),
        ...(decision.automatically ? { ai_suggested: true } : {}),
      },
    },
    SOURCE[next.sourceType],
    view,
    ctx,
  );
  if (row.kind !== 'writes') return row;
  const transactionId = row.result.id;
  // A receipt photo already in storage goes with the row; one still uploading is the phone's to link.
  const receipt = receiptPath(next.sourceImageUri);
  const inserts = row.writes.insert.map((write) =>
    write.table === 'transactions' && receipt ? { ...write, row: { ...write.row, receipt_image_url: receipt } } : write,
  );
  const close = closeCapture(next.id, 'approved', transactionId, ctx);
  const rule = decision.similar ? planSimilarRule(proposal, decision.edits ?? {}, view, ctx) : planned({}, null);
  if (rule.kind !== 'writes') return rule;
  return planned(
    {
      insert: [...inserts, ...rule.writes.insert],
      patch: [...(close.patch ?? []), ...rule.writes.patch],
      softDelete: close.softDelete ?? [],
    },
    {
      decision: 'approve',
      transactionId,
      rule: rule.result,
      captureMarks: closeMarks(next, decision.automatically ? 'auto_added' : 'added', transactionId),
    },
  );
}

/**
 * A scanned receipt that is a payment the user already has: the lines and the photo go on that
 * payment, the capture closes as approved, and nothing new is added. A photo the payment already has
 * stays.
 */
function attach(
  proposal: ProposedTransaction,
  decision: Extract<ReviewDecision, { kind: 'attach' }>,
  view: ReviewView,
  ctx: PlanContext,
): Planned<ReviewChanges> {
  if (!proposal.receipt) return refused('Moni read no lines on this receipt.');
  const payment = view.transactionsById[decision.transactionId];
  if (!payment) return refused('That payment is gone');
  if (payment.splitId) return refused('That payment is in a split. Add the receipt from the split.');
  const lines = planReceiptDetails(payment.id, proposal.receipt, view, ctx);
  if (lines.kind !== 'writes') return lines;
  const photo = payment.receiptImageUrl ? null : receiptPath(proposal.sourceImageUri);
  const patch = lines.writes.patch.map((write) =>
    write.table === 'transactions' && photo ? { ...write, patch: { ...write.patch, receipt_image_url: photo } } : write,
  );
  const close = closeCapture(proposal.id, 'approved', payment.id, ctx);
  return planned(
    { patch: [...patch, ...(close.patch ?? [])], softDelete: close.softDelete ?? [] },
    {
      decision: 'attach',
      transactionId: null,
      attached: { transactionId: payment.id, metadata: payment.metadata, receiptImageUrl: payment.receiptImageUrl },
      rule: null,
      captureMarks: closeMarks(proposal, 'added', payment.id),
    },
  );
}

/** A decided capture refuses a second decision. */
export function planReview(
  proposal: ProposedTransaction,
  decision: ReviewDecision,
  view: ReviewView,
  ctx: PlanContext,
): Planned<ReviewChanges> {
  if (proposal.status === 'approved' || proposal.status === 'rejected') return refused('This capture was already reviewed.');
  if (decision.kind === 'approve') return approve(proposal, decision, view, ctx);
  if (decision.kind === 'attach') return attach(proposal, decision, view, ctx);
  return planned(closeCapture(proposal.id, 'rejected', null, ctx), {
    decision: 'notMine',
    transactionId: null,
    rule: null,
    captureMarks: closeMarks(proposal, 'ignored', null),
  });
}

/**
 * Undo of a decision: the capture back in Review, the ledger row and a rule the decision created gone,
 * a payment an Attach changed back as it was, and the capture log back to waiting. `before` is the capture's row as stored before the decision;
 * `live` says whether the store still holds it, since a capture soft-deleted on close is written again
 * whole. Every write sets values, so running it twice converges.
 */
export function planReopen(
  before: StoredRow<'proposed_transactions'>,
  changes: Pick<ReviewChanges, 'transactionId' | 'rule' | 'attached'>,
  live: boolean,
  ctx: Pick<PlanContext, 'now'>,
): Planned<{ captureMarks: CaptureMark[] }> {
  const pending = { status: 'pending', reviewed_at: null, transaction_id: null, updated_at: ctx.now } as const;
  const writes: RowWrites = { insert: [], patch: [], softDelete: [] };
  if (live) writes.patch.push({ table: 'proposed_transactions', id: before.id, patch: pending });
  else writes.insert.push({ table: 'proposed_transactions', row: { ...before, ...pending, deleted: false } });
  if (changes.transactionId) writes.softDelete.push({ table: 'transactions', id: changes.transactionId, at: ctx.now });
  if (changes.attached) {
    const { transactionId, metadata, receiptImageUrl } = changes.attached;
    writes.patch.push({ table: 'transactions', id: transactionId, patch: { metadata, receipt_image_url: receiptImageUrl, updated_at: ctx.now } });
  }
  if (changes.rule?.created) writes.softDelete.push({ table: 'auto_add_rules', id: changes.rule.id, at: ctx.now });
  const captureMarks: CaptureMark[] = [];
  if (before.source_type === 'notification') captureMarks.push({ captureId: before.id, status: 'waiting_for_review' });
  const absorbed = capturePairingSchema.safeParse(before.pairing).data?.absorbed;
  if (absorbed?.sourceType === 'notification') {
    captureMarks.push({ captureId: absorbed.id, status: 'same_payment', pairedProposalId: before.id });
  }
  return { kind: 'writes', writes, result: { captureMarks } };
}

/**
 * The way out when Moni read an alert as moving the user's own money and it wasn't: the capture stays
 * in Review with the merchant the alert named. A bank's alert is spending out of that wallet; with no
 * source wallet the alert came from the side the money arrived in.
 */
export function planNotATransfer(proposal: ProposedTransaction, ctx: Pick<PlanContext, 'now'>): Planned<null> {
  return planned(
    {
      patch: [
        {
          table: 'proposed_transactions',
          id: proposal.id,
          patch: {
            type: proposal.walletId ? 'expense' : 'income',
            wallet_id: proposal.walletId ?? proposal.transferToWalletId,
            transfer_to_wallet_id: null,
            description: null,
            updated_at: ctx.now,
          },
        },
      ],
    },
    null,
  );
}
