'use client';

import {
  amountDraft,
  BALANCE_CORRECTION_TITLE,
  bankWroteMerchant,
  dateLabel,
  formatMoney,
  itemsLabel,
  MERCHANT_COPY,
  merchantName,
  planTransactionEdit,
  receiptDetails,
  receiptPath,
  splitForTransaction,
  type FinanceTransaction,
  type PaymentBill,
  clockTime,
  parseTypedAmount,
  walletChoices,
} from '@repo/core';
import { ME, type UpdateTransaction } from '@repo/types';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { NewCategoryDialog, newCategoryAction } from '@/components/categories/new-category';
import { DateField } from '@/components/controls/date-picker';
import { InPlace } from '@/components/controls/in-place';
import { Select } from '@/components/controls/select';
import { Icon } from '@/components/icon';
import { Block } from '@/components/states/skeleton';
import { FromTo } from '@/components/ledger/from-to';
import { Bubble, Glyph } from '@/components/ledger/glyph';
import { PaneTop } from '@/components/ledger/pane-top';
import { MerchantField } from '@/components/merchants/merchant-field';
import { ReceiptRow } from '@/components/receipt/receipt-row';
import { ReceiptUpload } from '@/components/receipt/receipt-upload';
import { openSplit, SplitChoice } from '@/components/split';
import { Face } from '@/components/split/faces';
import { rowOf } from '@/lib/activity-items';
import { splitByChat } from '@/lib/chat-agent';
import { categoryChoices, suggestedCategories } from '@/lib/category-pick';
import { splittable } from '@/lib/split';
import { commit, planContext } from '@/lib/ledger/commit';
import { SOURCE_ICONS, SOURCE_LABELS, rowAmount, sourceOf } from '@/lib/ledger/format';
import type { Ledger } from '@/lib/ledger/use-ledger';

export function DetailPane({
  ledger,
  transaction,
  bill,
  onClose,
  onDelete,
  onMakeBill,
  onChanged,
}: {
  ledger: Ledger;
  transaction: FinanceTransaction;
  /** Whether it is one of the bills, or could become one (#153). */
  bill: PaymentBill | null;
  onClose: () => void;
  onDelete: () => void;
  onMakeBill: () => void;
  onChanged: (changed: boolean) => void;
}) {
  const { projection, walletNames, calendar, now, userId, wallets } = ledger;
  const [editing, setEditing] = useState<'name' | 'amount' | 'note' | null>(null);
  const [draft, setDraft] = useState('');
  const [openedDraft, setOpenedDraft] = useState('');
  const changed = editing !== null && draft !== openedDraft;
  useEffect(() => onChanged(changed), [changed, onChanged]);
  useEffect(() => () => onChanged(false), [onChanged]);
  const [creating, setCreating] = useState(false);
  const [choosing, setChoosing] = useState(false);
  const splitButton = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    setEditing(null);
    setCreating(false);
    setChoosing(false);
  }, [transaction.id]);

  const row = rowOf(ledger, transaction);
  const amount = rowAmount(row);
  const source = sourceOf(transaction.metadata);
  const alert = transaction.metadata.alert as { text?: string } | undefined;
  const linked = transaction.debtActivityId !== null;
  const split = splitForTransaction(projection, transaction.id);
  const canSplit = splittable([transaction], userId).length === 1;
  const myShare = split && transaction.myShareMinor !== null ? rowAmount({ kind: 'expense', amountMinor: transaction.myShareMinor, currency: transaction.currency }) : null;
  const shares = split?.plan?.perSource.find((source) => source.transactionId === transaction.id)?.shares ?? {};
  const owing = split ? split.split.definition.people.filter((person) => person.key !== ME && (shares[person.key] ?? 0) > 0) : [];
  const debtOf = (name: string) => split?.debts.find((debt) => debt.counterpartyName.trim().toLowerCase() === name.trim().toLowerCase());
  const receipt = receiptDetails(transaction);
  const save = (data: UpdateTransaction, done: string) => {
    setEditing(null);
    commit(planTransactionEdit(transaction.id, data, projection, planContext(userId)), done);
  };
  const kind = transaction.type === 'income' ? 'income' : 'expense';
  const transfer = transaction.type === 'transfer';
  const correction = row.title === BALANCE_CORRECTION_TITLE && transaction.balanceCorrection;
  const named = !linked && !correction;
  const categories = categoryChoices(ledger, kind);
  const suggested = transaction.categoryId
    ? []
    : suggestedCategories(ledger, { type: transaction.type, merchant: transaction.merchant, text: transaction.description, sourceApp: null, categoryHint: null });

  const inPlace = (kind: 'name' | 'amount', initial: string) => {
    setDraft(initial);
    setOpenedDraft(initial);
    setEditing(kind);
  };
  const commitDraft = () => {
    if (editing === 'name') {
      const typed = draft.trim();
      if (typed === row.title) return setEditing(null);
      if (transfer) return save({ description: typed || null }, 'Name saved');
      const title = typed && typed !== rowOf(ledger, { ...transaction, title: null }).title ? typed : null;
      if (title === transaction.title) return setEditing(null);
      save({ title }, 'Name saved');
    } else if (editing === 'amount') {
      if (draft === amountDraft(transaction.amountMinor, transaction.currency)) return setEditing(null);
      const minor = parseTypedAmount(draft, transaction.currency);
      if (minor !== null) save({ amountMinor: minor }, 'Amount saved');
    } else if (editing === 'note') save({ notes: draft.trim() || null }, 'Note saved');
  };
  const editor = (label: string, className: string) => (
    <InPlace
      label={label}
      className={className}
      currency={editing === 'amount' ? transaction.currency : undefined}
      value={draft}
      onValue={setDraft}
      onSave={commitDraft}
      onCancel={() => setEditing(null)}
    />
  );

  return (
    <>
      <PaneTop title="Transaction" onBack={onClose}>
        {!linked && (
          <button type="button" className="icon-round icon-round-line press" aria-label="Delete transaction" onClick={onDelete}>
            <Icon name="delete-outline" size={22} />
          </button>
        )}
      </PaneTop>
      <div key={transaction.id} className="pane-content rise">
        <div className="pane-title-row" data-block="pane-title-row">
          <Bubble icon={row.icon} color={row.color} size={48} glyph={22} auto={transaction.autoAdded} />
          <div className="pane-titles">
            {editing === 'name' ? (
              editor('Name', 'in-place-name')
            ) : (
              <span className="pane-name-line">
                <span className="pane-name" onClick={() => named && inPlace('name', row.title)}>
                  {row.title}
                </span>
                {named && (
                  <button type="button" className="pencil press" aria-label="Edit name" onClick={() => inPlace('name', row.title)}>
                    <Glyph name="pencil-outline" size={16} />
                  </button>
                )}
              </span>
            )}
            <span className="meta">
              {dateLabel(calendar.dayKey(transaction.transactionDate), calendar.dayKey(now))} at {clockTime(transaction.transactionDate, calendar)}
              {transaction.autoAdded ? ', added automatically' : ''}
              {transaction.merchant && merchantName(transaction.merchant, ledger.aliases) !== transaction.merchant ? `, alert says ${transaction.merchant}` : ''}
            </span>
          </div>
        </div>
        {editing === 'amount' ? (
          editor('Amount', 'in-place-amount')
        ) : (
          <div className="pane-amount-row" data-block="pane-amount-row">
            <span className="pane-amount num" data-tone={amount.tone}>
              {(myShare ?? amount).text}
            </span>
            {!linked && (
              <button type="button" className="pencil press" aria-label="Edit amount" onClick={() => inPlace('amount', amountDraft(transaction.amountMinor, transaction.currency))}>
                <Glyph name="pencil-outline" size={16} />
              </button>
            )}
          </div>
        )}
        {myShare && <span className="meta pane-share">Your share of {formatMoney(transaction.amountMinor, transaction.currency)}</span>}
        <dl className="pane-fields">
          {!transfer && named && (
            <div className="pane-field" data-block="pane-field">
              <dt>{MERCHANT_COPY[kind].label}</dt>
              <dd>
                <MerchantField
                  ledger={ledger}
                  type={kind}
                  merchant={transaction.merchant}
                  alert={
                    source === 'notification' && transaction.merchant
                      ? { raw: transaction.merchant, always: bankWroteMerchant(transaction.merchant, alert?.text) }
                      : null
                  }
                  className="field-chip press"
                  onThis={(merchant) => save({ merchant }, `${MERCHANT_COPY[kind].label} saved`)}
                >
                  {(name) => (
                    <>
                      <Bubble mdi icon="storefront-outline" color={name ? row.color : null} size={26} glyph={15} />
                      <span className="select-value">{name ?? 'Add'}</span>
                      <Icon name="chevron-down" size={18} />
                    </>
                  )}
                </MerchantField>
              </dd>
            </div>
          )}
          {transaction.type !== 'transfer' && (
            <div className="pane-field" data-block="pane-field">
              <dt>Category</dt>
              <dd>
                <Select
                  label="Category"
                  className="field-chip press"
                  disabled={linked}
                  value={transaction.categoryId}
                  text={row.category ?? 'Pick a category'}
                  lead={<Bubble icon={row.icon} color={row.color} size={26} glyph={15} />}
                  listClassName="pane-pop"
                  options={categories.map((category) => ({ value: category.id, label: category.name, lead: <Bubble icon={category.icon} color={category.color} size={26} glyph={14} /> }))}
                  suggested={suggested}
                  action={newCategoryAction(() => setCreating(true))}
                  onChange={(id) => save({ categoryId: id }, `Moved to ${projection.categoriesById[id]?.name ?? 'that category'}`)}
                />
                {creating && (
                  <NewCategoryDialog
                    ledger={ledger}
                    type={kind}
                    onClose={(made) => {
                      setCreating(false);
                      if (made) save({ categoryId: made.id }, `Moved to ${made.name}`);
                    }}
                  />
                )}
              </dd>
            </div>
          )}
          <div className="pane-field" data-block="pane-field">
            <dt>Wallet</dt>
            <dd>
              <Select
                label="Wallet"
                className="field-chip press"
                disabled={linked}
                value={transaction.walletId}
                listClassName="pane-pop"
                text={row.kind === 'transfer' ? <FromTo from={row.wallet} to={row.toWallet} /> : row.wallet}
                triggerLabel={row.kind === 'transfer' ? `Wallet: ${row.wallet} to ${row.toWallet}` : undefined}
                options={walletChoices(wallets, ledger.currency, { lockedTo: row.kind === 'transfer' || transaction.splitId ? transaction.currency : null })
                  .map((wallet) => ({
                    value: wallet.id,
                    label: wallet.name,
                    lead: <Bubble mdi icon={wallet.icon} color={wallet.color} size={26} glyph={14} />,
                  }))}
                onChange={(id) => save({ walletId: id }, `Moved to ${walletNames[id] ?? 'that wallet'}`)}
              />
            </dd>
          </div>
          {transaction.type !== 'transfer' && (
            <div className="pane-field" data-block="pane-field">
              <dt>Type</dt>
              <dd>
                <Select
                  label="Type"
                  className="field-chip press"
                  disabled={linked}
                  value={transaction.type}
                  lead={
                    <span className="mini-bubble">
                      <Glyph name="swap-vertical" size={15} />
                    </span>
                  }
                  options={[
                    { value: 'expense', label: 'Expense' },
                    { value: 'income', label: 'Income' },
                  ]}
                  onChange={(type) => save({ type, categoryId: null }, type === 'income' ? 'Now income' : 'Now an expense')}
                />
              </dd>
            </div>
          )}
          <div className="pane-field" data-block="pane-field">
            <dt>Date</dt>
            <dd>
              <DateField
                label="Date"
                className="field-chip press"
                disabled={linked}
                value={calendar.dayKey(transaction.transactionDate)}
                today={calendar.dayKey(now)}
                lead={
                  <span className="mini-bubble">
                    <Glyph name="calendar-blank-outline" size={15} />
                  </span>
                }
                onChange={(day) => {
                  const at = new Date(transaction.transactionDate);
                  const shift = calendar.startOfDay(day).getTime() - calendar.startOfDay(calendar.dayKey(at)).getTime();
                  save({ transactionDate: new Date(at.getTime() + shift).toISOString() }, 'Date saved');
                }}
              />
            </dd>
          </div>
          <div className="pane-field" data-block="pane-field">
            <dt>Place</dt>
            <dd className="field-chip field-static">
              <span className="mini-bubble">
                <Glyph name="map-marker-outline" size={15} />
              </span>
              <span className="select-value">{transaction.locationName ?? 'No place'}</span>
            </dd>
          </div>
          <div className="pane-field" data-block="pane-field">
            <dt>Source</dt>
            <dd className="field-chip field-static">
              <span className="mini-bubble">
                <Glyph name={SOURCE_ICONS[source]} size={15} />
              </span>
              <span className="select-value">{SOURCE_LABELS[source]}</span>
            </dd>
          </div>
        </dl>
        {alert?.text && (
          <figure className="pane-alert">
            <figcaption className="caps">{source === 'notification' ? 'Bank alert' : 'Moni read'}</figcaption>
            <blockquote>&ldquo;{alert.text}&rdquo;</blockquote>
          </figure>
        )}
        {owing.length > 0 && (
          <section className="pane-owes" aria-label="Owes you">
            <span className="caps">Owes you</span>
            {owing.map((person) => {
              const debt = debtOf(person.name);
              const inner = (
                <>
                  <Face people={split!.split.definition.people} person={person} size={32} />
                  <span className="pane-owes-name">{person.name}</span>
                  <b className="num">{formatMoney(shares[person.key]!, transaction.currency)}</b>
                  {debt && <Glyph name="chevron-right" size={18} />}
                </>
              );
              return debt ? (
                <Link key={person.key} href={`/debts?person=${debt.id}`} className="pane-owes-row press">
                  {inner}
                </Link>
              ) : (
                <span key={person.key} className="pane-owes-row">
                  {inner}
                </span>
              );
            })}
          </section>
        )}
        {receiptPath(transaction.receiptImageUrl) !== null ? (
          <ReceiptRow stored={transaction.receiptImageUrl} name={row.title} items={receipt?.lines.length ?? null} />
        ) : receipt ? (
          <div className="receipt-row">
            <span className="receipt-thumb">
              <Glyph name="receipt-text-outline" size={20} />
            </span>
            <span className="receipt-row-text">
              <b>Receipt</b>
              <span>{itemsLabel(receipt.lines.length)}</span>
            </span>
          </div>
        ) : transaction.type === 'expense' && !linked ? (
          <ReceiptUpload ledger={ledger} transaction={transaction} look="row" />
        ) : null}
        {bill?.kind === 'bill' ? (
          <Link href="/budget" className="pane-note pane-bill press">
            <Glyph name="repeat" size={20} />
            {bill.once ? 'One-time bill' : 'Monthly bill'}
            <Glyph name="chevron-right" size={18} />
          </Link>
        ) : bill && !linked ? (
          <button type="button" className="pane-note pane-bill press" onClick={onMakeBill}>
            <Glyph name="repeat" size={20} />
            Make it a bill
            <Glyph name="chevron-right" size={18} />
          </button>
        ) : null}
        {editing === 'note' ? (
          editor('Note', 'in-place-note')
        ) : (
          <button type="button" className="pane-note press" onClick={() => (setDraft(transaction.notes ?? ''), setOpenedDraft(transaction.notes ?? ''), setEditing('note'))}>
            <Glyph name="note-text-outline" size={20} />
            {transaction.notes ?? 'Add a note'}
          </button>
        )}
        {linked && <p className="meta pane-linked">This row belongs to a debt. Change it on Debts.</p>}
        {split ? (
          <div className="split-foot">
            <button
              type="button"
              className="btn btn-sand btn-lg press"
              onClick={() => openSplit([transaction.id, ...split.split.definition.sources.map((source) => source.transactionId).filter((id) => id !== transaction.id)])}
            >
              Edit split
            </button>
          </div>
        ) : canSplit ? (
          <div className="split-foot">
            <button
              ref={splitButton}
              type="button"
              className="btn btn-ink btn-lg press"
              aria-haspopup={splitByChat() ? 'menu' : undefined}
              aria-expanded={splitByChat() ? choosing : undefined}
              onClick={() => (splitByChat() ? setChoosing(!choosing) : openSplit([transaction.id]))}
            >
              <Glyph name="account-multiple-outline" size={20} />
              Split
            </button>
            {choosing && (
              <SplitChoice anchor={splitButton} billIds={[transaction.id]} title={`Split ${formatMoney(transaction.amountMinor, transaction.currency)}`} side="top" onClose={() => setChoosing(false)} />
            )}
          </div>
        ) : null}
      </div>
    </>
  );
}

const PANE_FIELDS = ['Merchant', 'Category', 'Wallet', 'Type', 'Date', 'Place', 'Source'] as const;

export function DetailPaneLoading({ onClose }: { onClose: () => void }) {
  return (
    <>
      <PaneTop title="Transaction" onBack={onClose}>
        <button type="button" className="icon-round icon-round-line" aria-label="Delete transaction" disabled>
          <Icon name="delete-outline" size={22} />
        </button>
      </PaneTop>
      <div className="pane-content" aria-busy="true">
        <div className="pane-title-row" data-block="pane-title-row">
          <Block shape="circle" h={48} />
          <div className="pane-titles pane-titles-loading">
            <Block w={110} h={18} />
            <Block w={180} h={10} />
          </div>
        </div>
        <div className="pane-amount-row pane-amount-loading" data-block="pane-amount-row">
          <Block w={190} h={36} />
        </div>
        <dl className="pane-fields">
          {PANE_FIELDS.map((label) => (
            <div key={label} className="pane-field" data-block="pane-field">
              <dt>{label}</dt>
              <dd>
                <Block h={38} />
              </dd>
            </div>
          ))}
        </dl>
      </div>
    </>
  );
}
