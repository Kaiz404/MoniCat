import {
  decimalToMinor,
  extractedReceiptSchema,
  receiptDetailsSchema,
  type ExtractResult,
  type ExtractedTransaction,
  type MinorAmount,
  type ReceiptDetails,
} from '@repo/types';

import { knownCurrencyCode } from '../currencies';
import { formatMoney, plural } from '../glossary';
import { merchantKey } from '../read-model/merchants';
import { compactWalletNames } from '../read-model/transaction-row';
import type { FinanceCategory, FinanceTransaction, FinanceWallet } from '../read-model/types';
import { guessCategory } from './category-guess';
import { resolveOccurredAt } from './occurred-at';
import { saysMoneyIn, saysNewMoney, saysNoEntry, spokenCategoryHint, spokenMoney } from './spoken';

export type ReadContext = {
  /** Every wallet, main-currency ones first: the first stands in when nothing else picks one. */
  wallets: FinanceWallet[];
  categories: Pick<FinanceCategory, 'id' | 'name' | 'type' | 'isActive'>[];
  /** Newest first. */
  history: FinanceTransaction[];
  defaultWalletId: string | null;
  /** The sentence the user said or typed; left out for a photo. */
  said?: string;
};

export type ReadDraft = {
  kind: 'expense' | 'income' | 'transfer';
  /** The shop or note; a transfer's description. */
  merchant: string;
  amountMinor: MinorAmount;
  categoryId: string | null;
  /** The wallet it goes through, or a transfer's source. */
  walletId: string | null;
  /** Where a transfer lands; null for the rest, or when the words don't say. */
  toWalletId: string | null;
  /** ISO time the purchase happened. */
  transactionDate: string;
  /** The one line that says why Moni filled the fields as it did. */
  evidence: string;
  /** How many items the receipt lists; null when the reader has no count. Never edited. */
  itemCount: number | null;
  /** The receipt's priced lines and extras, saved with the transaction as `metadata.receipt`; null when none. */
  receipt: ReceiptDetails | null;
};

/** `unreadable`: Moni found no amount. `unavailable`: the reader could not be reached. */
export type ReadFailure = 'unreadable' | 'unavailable';

export type ReadDraftResult = { status: 'ok'; draft: ReadDraft } | { status: ReadFailure; reason: string };

const UNREADABLE = "Moni couldn't find a total";
const MAX_RECEIPT_ITEMS = 200;

/** The wire is cast, not parsed, so an older or odd reader can send anything here. */
export function receiptItemCount(value: unknown): number | null {
  return typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= MAX_RECEIPT_ITEMS ? value : null;
}

/** The reader's receipt lines in minor units; null when it read no lines or sent something the schema refuses. */
export function receiptFromExtraction(extraction: Pick<ExtractedTransaction, 'amount' | 'receipt'>): ReceiptDetails | null {
  const wire = extractedReceiptSchema.safeParse(extraction.receipt);
  if (!wire.success || wire.data.lines.length === 0) return null;
  const minor = (amount: number | undefined) => (amount === undefined ? null : decimalToMinor(amount));
  try {
    const parsed = receiptDetailsSchema.safeParse({
      totalMinor: decimalToMinor(extraction.amount),
      lines: wire.data.lines.map((line) => ({ name: line.name, quantity: line.quantity ?? null, amountMinor: decimalToMinor(line.amount) })),
      subtotalMinor: minor(wire.data.subtotal),
      taxMinor: minor(wire.data.tax),
      serviceChargeMinor: minor(wire.data.serviceCharge),
      discountMinor: minor(wire.data.discount),
      linesMatchTotal: wire.data.linesMatchTotal,
    });
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

/**
 * A receipt read for a transaction already in the ledger (a bank alert or a typed entry): only its
 * lines, never a new transaction. Null when the reader found no total or no lines.
 */
export function receiptFromResult(result: ExtractResult): ReceiptDetails | null {
  if (result.status !== 'ok') return null;
  return receiptFromExtraction(result.extraction);
}

/** "1 item", "6 items". */
export function itemsLabel(count: number): string {
  return plural(count, 'item');
}

function categoryFor(extraction: ExtractedTransaction, kind: ReadDraft['kind'], context: ReadContext): string | null {
  return guessCategory(
    {
      type: kind,
      merchant: extraction.merchant,
      text: extraction.description ?? context.said ?? null,
      sourceApp: null,
      categoryHint: extraction.categoryHint ?? (context.said ? spokenCategoryHint(context.said) : null),
    },
    context.history,
    context.categories,
  ).prefill;
}

/** The picked wallet's currency, else the receipt's own when it is a real code, else the first wallet's. */
function readCurrency(walletId: string | null, extraction: ExtractedTransaction, context: ReadContext): string {
  const picked = context.wallets.find((wallet) => wallet.id === walletId)?.currency;
  return picked ?? knownCurrencyCode(extraction.currency) ?? context.wallets[0]?.currency ?? 'USD';
}

/** The wallet the words named, else the one that paid this shop last, else the default. */
function walletFor(extraction: ExtractedTransaction, context: ReadContext): { walletId: string | null; evidence: string | null } {
  const ids = new Set(context.wallets.map((wallet) => wallet.id));
  if (extraction.walletId && ids.has(extraction.walletId)) {
    return { walletId: extraction.walletId, evidence: null };
  }
  const [only, ...others] = context.wallets;
  if (only && others.length === 0) return { walletId: only.id, evidence: null };
  const key = merchantKey(extraction.merchant);
  const visits = key ? context.history.filter((row) => ids.has(row.walletId) && merchantKey(row.merchant) === key) : [];
  const last = visits[0];
  if (last) {
    const streak = visits.findIndex((row) => row.walletId !== last.walletId);
    const count = streak === -1 ? visits.length : streak;
    const name = compactWalletNames(context.wallets)[last.walletId];
    return {
      walletId: last.walletId,
      evidence: `You didn't say a wallet. ${name} paid your last ${count === 1 ? '' : `${count} `}${extraction.merchant} visit${count === 1 ? '' : 's'}.`,
    };
  }
  const fallback =
    (context.defaultWalletId && ids.has(context.defaultWalletId) ? context.defaultWalletId : null) ?? context.wallets[0]?.id ?? null;
  const name = context.wallets.find((w) => w.id === fallback)?.name;
  return { walletId: fallback, evidence: name ? `You didn't say a wallet. Moni picked ${name}.` : null };
}

type Sides = { kind: ReadDraft['kind']; walletId: string | null; toWalletId: string | null; guessed: string | null };

/**
 * Both ends of a transfer. Words often name one wallet ("topped up TNG 50"), so Moni fills the other with
 * the default, for the user to check. New money ("added 48 in cash") is income, whatever source the reader guessed. With no second wallet in that currency it is money in or out.
 */
function transferSides(extraction: ExtractedTransaction, context: ReadContext): Sides {
  const find = (id: string | null | undefined) => context.wallets.find((wallet) => wallet.id === id) ?? null;
  const moneyIn = !!context.said && saysMoneyIn(context.said);
  let from = find(extraction.walletId);
  let to = find(extraction.transferToWalletId);
  if (from && to && (from.id === to.id || from.currency !== to.currency)) to = null;
  const into = to ?? from;
  if (into && context.said && saysNewMoney(context.said)) {
    return { kind: 'income', walletId: into.id, toWalletId: null, guessed: null };
  }
  if (from && !to && moneyIn) [from, to] = [null, from];
  if (from && to) return { kind: 'transfer', walletId: from.id, toWalletId: to.id, guessed: null };
  const named = from ?? to;
  if (!named) {
    return { kind: 'transfer', walletId: find(context.defaultWalletId)?.id ?? context.wallets[0]?.id ?? null, toWalletId: null, guessed: null };
  }
  const others = context.wallets.filter((wallet) => wallet.id !== named.id && wallet.currency === named.currency);
  const other = others.find((wallet) => wallet.id === context.defaultWalletId) ?? others[0];
  if (!other) return { kind: to ? 'income' : 'expense', walletId: named.id, toWalletId: null, guessed: null };
  return {
    kind: 'transfer',
    walletId: from ? from.id : other.id,
    toWalletId: to ? to.id : other.id,
    guessed: other.name,
  };
}

function namedWallet(said: string, wallets: readonly FinanceWallet[]): string | null {
  const text = ` ${said.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ')} `;
  const byName = wallets.find((wallet) => {
    const name = wallet.name.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
    return name !== '' && text.includes(` ${name} `);
  });
  if (byName) return byName.id;
  const cash = text.includes(' cash ') ? wallets.filter((wallet) => wallet.type === 'cash') : [];
  return cash.length === 1 ? cash[0]!.id : null;
}

/** The reader sometimes passes over a sentence that plainly names money; the words themselves then fill the draft. */
function extractionFromWords(context: ReadContext): ExtractedTransaction | null {
  const { said } = context;
  if (!said || saysNoEntry(said)) return null;
  const amountMinor = spokenMoney(said);
  if (amountMinor === null) return null;
  return {
    amount: amountMinor / 100,
    type: saysMoneyIn(said) ? 'income' : 'expense',
    currency: '',
    merchant: null,
    description: null,
    walletHint: null,
    categoryHint: null,
    walletId: namedWallet(said, context.wallets),
    transferToWalletHint: null,
    transferToWalletId: null,
    confidence: 0.5,
    reasoning: 'Moni read the amount from your words.',
    occurredAt: null,
  };
}

export function draftFromExtraction(result: ExtractResult, context: ReadContext, capturedAt: Date): ReadDraftResult {
  if (result.status === 'unavailable') return { status: 'unavailable', reason: result.reason };
  const read = result.status === 'ok' && decimalToMinor(result.extraction.amount ?? 0) > 0 ? result.extraction : null;
  const extraction = read ?? extractionFromWords(context);
  if (!extraction) return { status: 'unreadable', reason: UNREADABLE };
  const amountMinor = decimalToMinor(extraction.amount) as MinorAmount;
  const transactionDate = resolveOccurredAt(extraction.occurredAt, capturedAt);

  const sides = extraction.type === 'transfer' ? transferSides(extraction, context) : null;
  if (sides?.kind === 'transfer') {
    return {
      status: 'ok',
      draft: {
        kind: 'transfer',
        merchant: extraction.description ?? '',
        amountMinor,
        categoryId: null,
        walletId: sides.walletId,
        toWalletId: sides.toWalletId,
        transactionDate,
        evidence: sides.guessed ? `You named one wallet. Moni picked ${sides.guessed} for the other.` : extraction.reasoning,
        itemCount: null,
        receipt: null,
      },
    };
  }

  const kind = sides?.kind ?? (extraction.type === 'income' ? 'income' : 'expense');
  const wallet = sides ? { walletId: sides.walletId, evidence: null } : walletFor(extraction, context);
  const itemCount = receiptItemCount(extraction.itemCount);
  const total =
    itemCount === null
      ? null
      : `Moni read ${itemsLabel(itemCount)} and a total of ${formatMoney(amountMinor, readCurrency(wallet.walletId, extraction, context))}.`;
  return {
    status: 'ok',
    draft: {
      kind,
      merchant: extraction.merchant ?? extraction.description ?? '',
      amountMinor,
      categoryId: categoryFor(extraction, kind, context),
      walletId: wallet.walletId,
      toWalletId: null,
      transactionDate,
      evidence: total ? [total, wallet.evidence].filter(Boolean).join(' ') : (wallet.evidence ?? extraction.reasoning),
      itemCount,
      receipt: receiptFromExtraction(extraction),
    },
  };
}
