import {
  amountDraft,
  ownTitle,
  planTransaction,
  planTransfer,
  refused,
  type Calendar,
  type DayKey,
  type LedgerView,
  type PlanContext,
  type Planned,
  parseTypedAmount,
  type ReadDraft,
} from '@repo/core';
import { createTransactionSchema } from '@repo/types';

export type AddMode = 'choose' | 'type' | 'ask';

export type AddKind = 'expense' | 'income' | 'transfer';

export type AddForm = {
  kind: AddKind;
  /** As typed: "12.50", "1,200". */
  amount: string;
  walletId: string | null;
  toWalletId: string | null;
  categoryId: string | null;
  /** The day it happened; null is today. */
  day: DayKey | null;
  /** The exact time Moni read, kept while the day stays the one Moni picked. */
  at: string | null;
  location: string;
  /** Who an expense or income was with. */
  merchant: string | null;
  /** What it was for: the payment's own name, or a transfer's description. */
  note: string;
  /** Why Moni filled the fields as it did; null for a form the user typed. */
  evidence: string | null;
};

export const EMPTY_ADD_FORM: AddForm = {
  kind: 'expense',
  amount: '',
  walletId: null,
  toWalletId: null,
  categoryId: null,
  day: null,
  at: null,
  location: '',
  merchant: null,
  note: '',
  evidence: null,
};

export const ADD_COPY: Record<AddKind, { tab: string; save: string; wallet: string; added: string }> = {
  expense: { tab: 'Expense', save: 'Add expense', wallet: 'Paid with', added: 'Expense added' },
  income: { tab: 'Income', save: 'Add income', wallet: 'Paid into', added: 'Income added' },
  transfer: { tab: 'Transfer', save: 'Add transfer', wallet: 'From', added: 'Transfer added' },
};

export function formFromDraft(draft: ReadDraft, currency: string, calendar: Calendar): AddForm {
  return {
    kind: draft.kind,
    amount: amountDraft(draft.amountMinor, currency),
    walletId: draft.walletId,
    toWalletId: draft.toWalletId,
    categoryId: draft.categoryId,
    day: calendar.dayKey(draft.transactionDate),
    at: draft.transactionDate,
    location: '',
    merchant: draft.kind === 'transfer' ? null : draft.merchant.trim() || null,
    note: draft.kind === 'transfer' ? draft.merchant : '',
    evidence: draft.evidence,
  };
}

/** The user's own change: from then on the form is theirs, so it saves as Manual. */
export function editForm(form: AddForm, patch: Partial<AddForm>): AddForm {
  return { ...form, ...patch, evidence: null };
}

/** When it happened: Moni's own time on Moni's day, now for today, else the start of the day. */
export function addedAt(form: Pick<AddForm, 'day' | 'at'>, calendar: Calendar, now: Date): string {
  if (form.at && form.day === calendar.dayKey(form.at)) return form.at;
  if (!form.day || form.day === calendar.dayKey(now)) return now.toISOString();
  return calendar.startOfDay(form.day).toISOString();
}

/** The rows Add writes. Moni's reads are sourced to Moni, typed ones to Manual. */
export function planAdd(
  form: AddForm,
  view: Pick<LedgerView, 'walletsById'>,
  calendar: Calendar,
  ctx: PlanContext,
  now: Date,
): Planned<{ id: string }> {
  if (!form.walletId) return { kind: 'needsInput', field: 'wallet' };
  const wallet = view.walletsById[form.walletId];
  if (!wallet) return refused('Wallet not found');
  const amountMinor = parseTypedAmount(form.amount, wallet.currency);
  if (amountMinor === null) return refused('Enter an amount above zero.');
  const source = form.evidence === null ? 'manual' : 'moni';
  const transactionDate = addedAt(form, calendar, now);
  const note = form.note.trim() || null;
  if (form.kind === 'transfer') {
    return planTransfer(
      { fromWalletId: form.walletId, toWalletId: form.toWalletId ?? '', amountMinor, description: note, transactionDate },
      source,
      view,
      ctx,
    );
  }
  const title = ownTitle({ title: note, merchant: form.merchant });
  const parsed = createTransactionSchema.safeParse({
    walletId: form.walletId,
    amountMinor,
    type: form.kind,
    categoryId: form.categoryId,
    merchant: form.merchant,
    ...(title ? { metadata: { title } } : {}),
    locationName: form.location.trim() || null,
    transactionDate,
  });
  if (!parsed.success) return refused(parsed.error.errors[0]?.message ?? 'Check this transaction.');
  return planTransaction(parsed.data, source, view, ctx);
}
