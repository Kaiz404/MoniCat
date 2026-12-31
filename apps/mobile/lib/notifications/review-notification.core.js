/** Payloads only, no library calls: index.js and scripts/notification-review-suite.mjs require it. */

const REVIEW_TASK = 'moni-review-notification-action';
const REVIEW_CATEGORY = 'moni-review';
const APPROVED_CATEGORY = 'moni-review-approved';
const DECIDED_CATEGORY = 'moni-review-decided';
/** Android fixes a channel's importance once created, so the heads-up first alert needs its own channel. */
const HEADS_UP_CHANNEL = 'moni-review-first';
const QUIET_CHANNEL = 'moni-review';
const WAITING_IDENTIFIER = 'moni-waiting';
/** Low: it only keeps the app icon's badge up, which Android draws from a shown notification. */
const WAITING_CHANNEL = 'moni-review-waiting';
const APPROVED_MS = 8000;
/** Android tints the small icon and the actions with it. */
const ACCENT = '#236B47';

/** Same order as the Review card. */
const REVIEW_ACTIONS = [
  { id: 'not-mine', title: 'Not mine' },
  { id: 'approve', title: 'Approve' },
];
const APPROVED_ACTIONS = [
  { id: 'undo', title: 'Undo' },
  { id: 'similar', title: "Don't ask about similar" },
];
const DECIDED_ACTIONS = [{ id: 'undo', title: 'Undo' }];

const AUTO_ADDED_IDENTIFIER = 'moni-auto-added';
const AUTO_ADDED_CHANNEL = 'moni-auto-added';
const AUTO_ADDED_CATEGORY = 'moni-auto-added';
const AUTO_ADDED_ACTIONS = [{ id: 'undo-auto-added', title: 'Undo' }];

const OWN_PACKAGES = new Set(['com.monicat.android', 'com.monicat.android.e2e']);
const MINUS = '−';

function isOwnNotification(packageName) {
  return OWN_PACKAGES.has(packageName);
}

/** Glossary money: U+2212 minus for expenses, `+` for income, transfers unsigned. */
function formatAmount(amountMinor, currency, type) {
  const code = String(currency || 'MYR').toUpperCase();
  const symbol = code === 'MYR' ? 'RM' : `${code} `;
  const digits = (Math.abs(Number(amountMinor)) / 100).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  const sign = type === 'income' ? '+' : type === 'transfer' ? '' : MINUS;
  return `${sign}${symbol}${digits}`;
}

const MERCHANT_WORD = { expense: 'at', income: 'from', transfer: 'to' };

function amountWithMerchant(merchant, amountMinor, currency, type) {
  const amount = formatAmount(amountMinor, currency, type);
  return merchant ? `${amount} ${MERCHANT_WORD[type] || 'at'} ${merchant}` : amount;
}

function identifierFor(proposalId) {
  return `review-${proposalId}`;
}

function moniLine(categoryName, seenCount) {
  if (!categoryName) return null;
  const like =
    seenCount > 1 ? `, like the last ${seenCount} times` : seenCount === 1 ? ', like last time' : '';
  return `Moni: ${categoryName}${like}.`;
}

function buildReviewNotification({
  proposalId,
  bankName,
  merchant,
  amountMinor,
  currency,
  type,
  alertText,
  categoryName,
  seenCount,
  firstAlert,
}) {
  return {
    identifier: identifierFor(proposalId),
    channelId: firstAlert ? HEADS_UP_CHANNEL : QUIET_CHANNEL,
    title: amountWithMerchant(merchant, amountMinor, currency, type),
    subtitle: bankName || null,
    body: [alertText, moniLine(categoryName, seenCount)].filter(Boolean).join('\n'),
    categoryIdentifier: REVIEW_CATEGORY,
    actionIds: REVIEW_ACTIONS.map((action) => action.id),
    data: { kind: 'review', proposalId },
  };
}

function decided({ proposalId, title, body, categoryIdentifier, actions, outcome }) {
  return {
    identifier: identifierFor(proposalId),
    channelId: QUIET_CHANNEL,
    title,
    subtitle: null,
    body: body || '',
    categoryIdentifier,
    actionIds: actions.map((action) => action.id),
    data: { kind: 'decided', proposalId, outcome },
  };
}

function buildApprovedNotification({
  proposalId,
  merchant,
  amountMinor,
  currency,
  type,
  budgetText,
  outcome,
}) {
  return decided({
    proposalId,
    title: ['Approved', merchant, formatAmount(amountMinor, currency, type)].filter(Boolean).join(' '),
    body: budgetText,
    categoryIdentifier: APPROVED_CATEGORY,
    actions: APPROVED_ACTIONS,
    outcome,
  });
}

function buildAutoAddedNotification({ proposalId, merchant, amountMinor, currency, type, outcome }) {
  return decided({
    proposalId,
    title: ['Approved', merchant, formatAmount(amountMinor, currency, type)].filter(Boolean).join(' '),
    body: `Moni adds ${merchant ? `${merchant} ` : ''}alerts like this without asking.`,
    categoryIdentifier: DECIDED_CATEGORY,
    actions: DECIDED_ACTIONS,
    outcome,
  });
}

function buildNotMineNotification({ proposalId, outcome }) {
  return decided({
    proposalId,
    title: '1 not mine',
    body: 'Nothing was added.',
    categoryIdentifier: DECIDED_CATEGORY,
    actions: DECIDED_ACTIONS,
    outcome,
  });
}

function buildOpenAppNotification({ proposalId, merchant, amountMinor, currency, type, reason }) {
  return {
    identifier: identifierFor(proposalId),
    channelId: QUIET_CHANNEL,
    title: reason,
    subtitle: null,
    body: amountWithMerchant(merchant, amountMinor, currency, type),
    categoryIdentifier: null,
    actionIds: [],
    data: { kind: 'review', proposalId },
  };
}

function buildWaitingNotification(count) {
  return {
    identifier: WAITING_IDENTIFIER,
    channelId: WAITING_CHANNEL,
    title: `${count} ${count === 1 ? 'capture' : 'captures'} to review`,
    subtitle: null,
    body: '',
    categoryIdentifier: null,
    actionIds: [],
    data: { kind: 'waiting' },
  };
}

function addToAutoAddedDigest(digest, item, day) {
  const items = digest && digest.day === day ? digest.items : [];
  if (items.some((kept) => kept.transactionId === item.transactionId)) return { day, items };
  return { day, items: [...items, item] };
}

function spentTotal(items) {
  const currency = items[0].currency;
  if (!items.every((item) => item.type === 'expense' && item.currency === currency)) return null;
  const sum = items.reduce((total, item) => total + Math.abs(Number(item.amountMinor)), 0);
  return formatAmount(sum, currency, 'expense');
}

function buildAutoAddedDigestNotification({ digest, categoryName, budgetText }) {
  const latest = digest.items[digest.items.length - 1];
  const count = digest.items.length;
  const shown = amountWithMerchant(latest.merchant, latest.amountMinor, latest.currency, latest.type);
  const total = count > 1 ? spentTotal(digest.items) : null;
  const note = budgetText || categoryName || null;
  return {
    identifier: AUTO_ADDED_IDENTIFIER,
    channelId: AUTO_ADDED_CHANNEL,
    title:
      count === 1
        ? `Added ${shown}`
        : `${count} added automatically today${total ? `, ${total}` : ''}`,
    subtitle: null,
    body: (count === 1 ? [note] : [`Latest: ${shown}`, note]).filter(Boolean).join('\n'),
    categoryIdentifier: AUTO_ADDED_CATEGORY,
    actionIds: AUTO_ADDED_ACTIONS.map((action) => action.id),
    data: { kind: 'auto-added', transactionId: latest.transactionId, count },
  };
}

module.exports = {
  WAITING_IDENTIFIER,
  WAITING_CHANNEL,
  buildWaitingNotification,
  AUTO_ADDED_IDENTIFIER,
  AUTO_ADDED_CHANNEL,
  AUTO_ADDED_CATEGORY,
  AUTO_ADDED_ACTIONS,
  addToAutoAddedDigest,
  buildAutoAddedDigestNotification,
  REVIEW_TASK,
  REVIEW_CATEGORY,
  APPROVED_CATEGORY,
  DECIDED_CATEGORY,
  HEADS_UP_CHANNEL,
  QUIET_CHANNEL,
  APPROVED_MS,
  ACCENT,
  REVIEW_ACTIONS,
  APPROVED_ACTIONS,
  DECIDED_ACTIONS,
  isOwnNotification,
  identifierFor,
  buildReviewNotification,
  buildApprovedNotification,
  buildAutoAddedNotification,
  buildNotMineNotification,
  buildOpenAppNotification,
};
