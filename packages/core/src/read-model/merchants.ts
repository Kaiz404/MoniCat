import type { MerchantAlias, MinorAmount } from '@repo/types';

import { spendOf } from '../ledger';
import type { FinanceTransaction } from './types';

let merchantKeys: Map<string, string | null> | undefined;

/**
 * Drops id-like tokens (any digit), then keeps letters: "GRAB* A-12XY" and "Grab A-98QZ" become
 * "grab". Card processors write "GRAB*1234 KL": a reference right after the star means the
 * merchant is the part before it. Kept per text: bills, habits and names each ask it of every payment.
 */
export function merchantKey(merchant: string | null): string | null {
  if (!merchant) return null;
  merchantKeys ??= new Map();
  let key = merchantKeys.get(merchant);
  if (key === undefined) merchantKeys.set(merchant, (key = readMerchantKey(merchant)));
  return key;
}

/** A processor's letters-only reference, like the "PVMLWLSX" of "FACEBK *PVMLWLSX": no name that long has at most one vowel. */
const LETTER_REFERENCE = /^(?=[a-z]{8,}$)[^aeiouy]*[aeiouy]?[^aeiouy]*$/i;

/** The merchant before a star that a reference follows; null when the star joins two parts of a name. */
function beforeReference(text: string): string | null {
  const star = text.indexOf('*');
  if (star <= 0) return null;
  const next = text.slice(star + 1).trim().split(/\s+/)[0] ?? '';
  return /\d/.test(next) || LETTER_REFERENCE.test(next) ? text.slice(0, star) : null;
}

function readMerchantKey(merchant: string): string | null {
  const text = merchant.toLowerCase();
  const key = (beforeReference(text) ?? text.replace(/\*/g, ' '))
    .split(/\s+/)
    .filter((token) => !/\d/.test(token))
    .join(' ')
    .replace(/[^a-z\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return key || null;
}

/** "GRAB*1234 KL" reads "GRAB" and "7-ELEVEN 2201" reads "7-ELEVEN": a short number stays, as in "99 SPEEDMART". */
function withoutReferences(raw: string): string {
  const reference = (token: string) =>
    /\d\D*\d\D*\d/.test(token) || (/\d\D*\d/.test(token) && /[a-z]/i.test(token) && !/[a-z]{4}/i.test(token));
  const tokens = (beforeReference(raw) ?? raw).trim().split(/\s+/);
  return tokens.filter((token, index) => index === 0 || !reference(token)).join(' ') || raw;
}

const plain = (name: string) => name.trim().toLowerCase();

/** A name the user typed keeps its short number: "Tower 1" and "Tower 2" are two merchants, "TOWER 1123" is a code. */
function hasOwnNumber(text: string): boolean {
  return (
    /\d/.test(text) &&
    /[a-z]/.test(text) &&
    !text.includes('*') &&
    text.split(/\s+/).every((token) => !/\d/.test(token) || /^\d{1,2}$/.test(token))
  );
}

type Aliases = readonly Pick<MerchantAlias, 'rawKey' | 'displayName'>[];

export type MerchantGroups = {
  /** The merchant a payment's own text belongs to: one id for every code of it. */
  of: (text: string) => string;
  /** The merchant a list row's name stands for, as a link carries it. */
  named: (name: string) => string;
};

/**
 * Tells which payments went to one merchant. Codes the user gave one name are one merchant, and so
 * is a payment typed under that name; codes with no name are one merchant when only their
 * references differ. Two names the user gave stay two, even when only a number tells them apart.
 */
export function merchantGroups(aliases: Aliases): MerchantGroups {
  const nameByKey = new Map(aliases.map((alias) => [alias.rawKey, alias.displayName]));
  const given = new Set(aliases.map((alias) => plain(alias.displayName)));
  const byName = (name: string) => (/\d/.test(name) ? plain(name) : (merchantKey(name) ?? plain(name)));
  const byText = (text: string) => {
    if (given.has(plain(text)) || hasOwnNumber(text)) return byName(text);
    return merchantKey(text) ?? plain(withoutReferences(text));
  };
  const byKey = (text: string) => {
    const name = nameByKey.get(merchantKey(text) ?? '');
    return name === undefined ? null : byName(name);
  };
  return {
    of: (text) => byKey(text) ?? byText(text),
    named: (name) => (given.has(plain(name)) ? byName(name) : (byKey(name) ?? byText(name))),
  };
}

export function merchantName(
  raw: string | null,
  aliases: Aliases,
): string | null {
  const key = merchantKey(raw);
  return (key && aliases.find((alias) => alias.rawKey === key)?.displayName) || raw;
}

/** The user's own name for one payment; null when it only repeats the merchant. */
export function ownTitle(transaction: Pick<FinanceTransaction, 'title' | 'merchant'>): string | null {
  const title = transaction.title?.trim();
  return title && title !== transaction.merchant?.trim() ? title : null;
}

/** Whether two names read the same, apart from capitals and spacing. */
export function sameName(a: string, b: string): boolean {
  return plain(a) === plain(b);
}

/** What one payment is called: the user's own name for it, else its merchant's, else what was read with it. */
export function paymentName(
  transaction: Pick<FinanceTransaction, 'title' | 'merchant' | 'description'>,
  aliases: Aliases,
): string | null {
  const merchant = merchantName(transaction.merchant, aliases);
  return ownTitle({ title: transaction.title, merchant }) ?? merchant ?? transaction.description;
}

/** The merchant as its picker and row show it: the user's name, else the bank's code without its references. */
export function merchantLabel(raw: string, aliases: Aliases): string {
  const name = merchantName(raw, aliases)!;
  return name === raw ? withoutReferences(raw) : name;
}

/** What the merchant row and its picker say, by which way the money went. */
export const MERCHANT_COPY = {
  expense: { label: 'Merchant', ask: 'Who did you pay?', search: 'Search or add a merchant', create: 'New merchant' },
  income: { label: 'Paid by', ask: 'Who paid you?', search: 'Search or add a name', create: 'New name' },
} as const;

/** Whether the bank wrote this merchant, rather than the user having picked it for this one payment. */
export function bankWroteMerchant(merchant: string, alertText: string | null | undefined): boolean {
  if (!alertText) return looksLikeCode(merchant);
  const bare = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
  return bare(alertText).includes(bare(merchant));
}

export type MerchantChoice = {
  /** The merchant's group (`merchantGroups`). */
  id: string;
  name: string;
  payments: number;
  /** The category of its newest payment. */
  categoryId: string | null;
};

/**
 * Every merchant the user has paid or been paid by, and every one they named, for a payment to pick
 * from. The ones with the most payments of `type` lead. `merchant` is the payment's own, which is in
 * the list even when this is its first payment, and is `chosen`.
 */
export function merchantChoices(
  transactions: readonly FinanceTransaction[],
  aliases: Aliases,
  type: 'expense' | 'income',
  merchant: string | null = null,
): { choices: MerchantChoice[]; chosen: string | null } {
  const groups = merchantGroups(aliases);
  const byGroup = new Map<string, { newest: FinanceTransaction; payments: number; ofType: number }>();
  for (const transaction of transactions) {
    if (!transaction.merchant || transaction.type === 'transfer' || transaction.balanceCorrection) continue;
    const group = groups.of(transaction.merchant);
    let entry = byGroup.get(group);
    if (!entry) byGroup.set(group, (entry = { newest: transaction, payments: 0, ofType: 0 }));
    if (transaction.transactionDate > entry.newest.transactionDate) entry.newest = transaction;
    entry.payments += 1;
    if (transaction.type === type) entry.ofType += 1;
  }
  const paid = [...byGroup].map(([id, { newest, payments, ofType }]) => ({
    id,
    name: merchantLabel(newest.merchant!, aliases),
    payments,
    categoryId: newest.categoryId,
    ofType,
  }));
  const unpaid = new Map(
    aliases
      .map(({ displayName: name }) => ({ id: groups.named(name), name, payments: 0, categoryId: null, ofType: 0 }))
      .filter(({ id }) => !byGroup.has(id))
      .map((choice) => [choice.id, choice]),
  );
  const chosen = merchant?.trim() ? groups.of(merchant) : null;
  if (chosen !== null && !byGroup.has(chosen) && !unpaid.has(chosen))
    unpaid.set(chosen, { id: chosen, name: merchantLabel(merchant!, aliases), payments: 0, categoryId: null, ofType: 0 });
  const choices = [...paid, ...unpaid.values()]
    .sort((a, b) => b.ofType - a.ofType || b.payments - a.payments || a.name.localeCompare(b.name))
    .map(({ id, name, payments, categoryId }) => ({ id, name, payments, categoryId }));
  return { choices, chosen };
}

/** A picker's rows for what was typed, and the name it could add: null while blank or already a merchant. */
export function searchMerchants(choices: readonly MerchantChoice[], query: string): { shown: MerchantChoice[]; add: string | null } {
  const typed = query.trim();
  if (!typed) return { shown: [...choices], add: null };
  const wanted = plain(typed);
  return {
    shown: choices.filter((choice) => plain(choice.name).includes(wanted)),
    add: choices.some((choice) => plain(choice.name) === wanted) ? null : typed,
  };
}

export type MerchantSpend = {
  /** The user's name for it, else the bank's text, less its references once several codes add up. */
  name: string;
  payments: number;
  spentMinor: MinorAmount;
  /** The wallet most of these payments came from. */
  walletId: string;
  /** The category of its newest payment. */
  categoryId: string | null;
};

/** The biggest merchants among some spending, by total. Pass the payments under the bank's own text. */
export function topMerchants(
  transactions: readonly FinanceTransaction[],
  aliases: Aliases,
  limit: number,
): { merchants: MerchantSpend[]; count: number } {
  const groups = merchantGroups(aliases);
  const byGroup = new Map<
    string,
    { newest: FinanceTransaction; names: Set<string>; payments: number; spentMinor: number; wallets: Map<string, number> }
  >();
  for (const transaction of transactions) {
    const text = transaction.merchant ?? transaction.description;
    if (!text) continue;
    const group = groups.of(text);
    let entry = byGroup.get(group);
    if (!entry)
      byGroup.set(group, (entry = { newest: transaction, names: new Set(), payments: 0, spentMinor: 0, wallets: new Map() }));
    if (transaction.transactionDate > entry.newest.transactionDate) entry.newest = transaction;
    entry.names.add(merchantName(text, aliases) ?? text);
    entry.payments += 1;
    entry.spentMinor += Number(spendOf(transaction));
    entry.wallets.set(transaction.walletId, (entry.wallets.get(transaction.walletId) ?? 0) + 1);
  }
  const merchants = [...byGroup.values()]
    .map(({ newest, names, payments, spentMinor, wallets }): MerchantSpend => {
      const text = (newest.merchant ?? newest.description)!;
      const name = merchantName(text, aliases)!;
      return {
        name: names.size === 1 || name !== text ? name : withoutReferences(text),
        payments,
        spentMinor: spentMinor as MinorAmount,
        walletId: topWallet(wallets)!,
        categoryId: newest.categoryId,
      };
    })
    .sort((a, b) => b.spentMinor - a.spentMinor || a.name.localeCompare(b.name));
  return { merchants: merchants.slice(0, limit), count: merchants.length };
}

/** A code shows up in To name once it has this many payments. */
export const TO_NAME_MIN_PAYMENTS = 3;

export type MerchantPayment = {
  merchant: string | null;
  walletId: string;
  categoryId: string | null;
  transactionDate: string;
  fromAlert: boolean;
};

/** One merchant key: the bank's latest raw text for it and the user's name, if any. */
export type MerchantEntry = {
  key: string;
  raw: string;
  name: string | null;
  count: number;
  /** The wallet most of its payments came from, by name and by id. */
  wallet: string | null;
  walletId: string | null;
  categoryId: string | null;
  guess: string | null;
};

type Tally = {
  raw: string;
  latest: string;
  count: number;
  categoryId: string | null;
  coded: boolean;
  wallets: Map<string, number>;
};

/** Bank codes are shouting or carry references; "Starbucks" typed by hand is already a name. */
function looksLikeCode(raw: string): boolean {
  return /[*\d]/.test(raw) || !/[a-z]/.test(raw);
}

/** A title-cased key, when its words are long enough to read as a name ("grab food" is "Grab Food"). */
export function guessMerchantName(key: string): string | null {
  const words = key.split(' ');
  if (words.length > 3 || words.some((word) => word.length < 3)) return null;
  return words.map((word) => word[0]!.toUpperCase() + word.slice(1)).join(' ');
}

function topWallet(wallets: Map<string, number>): string | null {
  let best: string | null = null;
  let bestCount = 0;
  for (const [walletId, count] of wallets) {
    if (count > bestCount) {
      best = walletId;
      bestCount = count;
    }
  }
  return best;
}

/**
 * To name: codes from alerts with enough payments and no name yet, most payments first.
 * Named: every alias, most payments first.
 */
export function merchantNameList(
  payments: readonly MerchantPayment[],
  aliases: Aliases,
  walletNames: Record<string, string>,
): { toName: MerchantEntry[]; named: MerchantEntry[] } {
  const tallies = new Map<string, Tally>();
  for (const payment of payments) {
    const key = merchantKey(payment.merchant);
    if (!key || !payment.merchant) continue;
    const tally = tallies.get(key) ?? {
      raw: payment.merchant,
      latest: payment.transactionDate,
      count: 0,
      categoryId: payment.categoryId,
      coded: false,
      wallets: new Map<string, number>(),
    };
    tally.count += 1;
    tally.coded ||= payment.fromAlert || looksLikeCode(payment.merchant);
    tally.wallets.set(payment.walletId, (tally.wallets.get(payment.walletId) ?? 0) + 1);
    if (payment.transactionDate > tally.latest) {
      tally.latest = payment.transactionDate;
      tally.raw = payment.merchant;
      tally.categoryId = payment.categoryId ?? tally.categoryId;
    }
    tallies.set(key, tally);
  }

  const entry = (key: string, tally: Tally | undefined, name: string | null): MerchantEntry => {
    const walletId = tally ? topWallet(tally.wallets) : null;
    return {
      key,
      raw: tally?.raw ?? key.toUpperCase(),
      name,
      count: tally?.count ?? 0,
      wallet: walletId ? (walletNames[walletId] ?? null) : null,
      walletId,
      categoryId: tally?.categoryId ?? null,
      guess: guessMerchantName(key),
    };
  };
  const byCount = (a: MerchantEntry, b: MerchantEntry) =>
    b.count - a.count || a.raw.localeCompare(b.raw);

  const names = new Map(aliases.map((alias) => [alias.rawKey, alias.displayName]));
  const toName = [...tallies.entries()]
    .filter(
      ([key, tally]) =>
        !names.has(key) && tally.coded && tally.count >= TO_NAME_MIN_PAYMENTS,
    )
    .map(([key, tally]) => entry(key, tally, null))
    .sort(byCount);
  const named = [...names.entries()]
    .map(([key, name]) => entry(key, tallies.get(key), name))
    .sort(byCount);
  return { toName, named };
}
