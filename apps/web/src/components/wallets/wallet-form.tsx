'use client';

import { amountDraft, fitTypedAmount, parseTypedAmount, currencySymbol, PICKABLE_WALLET_COLOURS, pickedWalletColour, WALLET_COLOURS, WALLET_TYPES, walletColour, walletInk, walletTint, type FinanceWallet } from '@repo/core';
import { DEFAULT_WALLET_FINISH, walletFinishes, walletFinishIds, type WalletFinish } from '@repo/design';
import type { CreateWallet, MinorAmount, WalletType } from '@repo/types';
import { Radio, RadioGroup } from '@ui-sdk/react/radio';
import { useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react';
import { AmountInput } from '@/components/controls/amount-input';
import { Select } from '@/components/controls/select';
import { Glyph } from '@/components/ledger/glyph';
import { currencyChoices } from '@/lib/currencies';
import { WalletBadge } from './wallet-badge';
import { FinishLayer } from './wallet-finish';

/** New wallet or Edit wallet as typed; it lives with the screen so a resize keeps it. */
export type WalletDraft = { name: string; type: WalletType; currency: string; balance: string; colourId: string; finish: WalletFinish };

export function newWalletDraft(currency: string): WalletDraft {
  return { name: '', type: 'bank', currency, balance: '', colourId: WALLET_COLOURS[1].id, finish: DEFAULT_WALLET_FINISH };
}

export function editWalletDraft(wallet: FinanceWallet, balanceMinor: MinorAmount): WalletDraft {
  return {
    name: wallet.name,
    type: (WALLET_TYPES.some((type) => type.value === wallet.type) ? wallet.type : 'bank') as WalletType,
    currency: wallet.currency,
    balance: amountDraft(balanceMinor, wallet.currency),
    colourId: wallet.cardStyleId ?? WALLET_COLOURS[0].id,
    finish: wallet.finish,
  };
}

/** A new wallet with no balance typed starts at zero; a wallet being edited needs one. */
const startingBalance = (draft: WalletDraft) => typedBalance({ ...draft, balance: draft.balance || '0' });

function typedBalance(draft: Pick<WalletDraft, 'balance' | 'currency'>): MinorAmount | null {
  return parseTypedAmount(draft.balance, draft.currency, { signed: true, allowZero: true });
}

/** The balance to correct to, or null when it was left as Edit wallet opened with it, even if a payment has landed since. */
export function changedBalance(opened: WalletDraft, draft: WalletDraft): MinorAmount | null {
  const typed = typedBalance(draft);
  return typed === typedBalance(opened) ? null : typed;
}

export function walletToCreate(draft: WalletDraft): CreateWallet {
  const colour = walletColour(draft.colourId);
  return {
    name: draft.name.trim(),
    type: draft.type,
    currency: draft.currency,
    initialBalanceMinor: startingBalance(draft) ?? (0 as MinorAmount),
    color: colour.hex,
    icon: typeIcon(draft.type),
    cardStyleId: colour.id,
    finish: draft.finish,
  };
}

/** "2281.80" as "2,281.80", for a balance at rest; anything typed another way stays as typed. */
function groupThousands(text: string): string {
  return /^-?\d+(\.\d*)?$/.test(text) ? text.replace(/\B(?<!\.\d*)(?=(\d{3})+(?!\d))/g, ',') : text;
}

/** A wallet name's longest, on the card and on the phone. */
const WALLET_NAME_MAX = 30;

/** The name a key leaves when renaming on the card: Enter keeps the typed one, Escape puts back the one from before, other keys go on typing (null). */
export function endRename(key: string, typed: string, before: string): string | null {
  if (key === 'Enter') return typed;
  if (key === 'Escape') return before;
  return null;
}

export function typeIcon(type: string): string {
  return WALLET_TYPES.find((option) => option.value === type)?.icon ?? 'wallet';
}

export function WalletForm({
  editing,
  draft,
  onDraft,
  onSave,
  onClose,
  alertsFrom,
  linked,
}: {
  editing: boolean;
  draft: WalletDraft;
  onDraft: (draft: WalletDraft) => void;
  onSave: () => void;
  onClose: () => void;
  alertsFrom?: string | null;
  linked?: { userId: string; notificationPackage: string | null };
}) {
  const set = (patch: Partial<WalletDraft>) => onDraft({ ...draft, ...patch });
  const choices = useMemo(currencyChoices, []);
  const name = draft.name.trim();
  const balanceOk = (editing ? typedBalance(draft) : startingBalance(draft)) !== null;
  const ready = Boolean(name) && balanceOk;
  const tintName = walletTint(draft.colourId, draft.type);
  const tint = `var(--color-${tintName})`;
  const typeLabel = WALLET_TYPES.find((option) => option.value === draft.type)?.label ?? 'Wallet';
  const nameBefore = useRef(draft.name);
  const balanceBefore = useRef(draft.balance);
  const balanceInput = useRef<HTMLInputElement>(null);
  const [typingBalance, setTypingBalance] = useState(false);
  // Taking the commas out drops the browser's selection, and typing after Tab would add to the old balance.
  useLayoutEffect(() => {
    if (typingBalance) balanceInput.current?.select();
  }, [typingBalance]);
  const keys = (event: KeyboardEvent) => {
    if (event.key === 'Enter' && event.target instanceof HTMLInputElement) {
      event.preventDefault();
      if (ready) onSave();
    } else if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      onClose();
    }
  };
  /** Escape on a changed balance puts it back and ends that field, not the form. */
  const balanceKeys = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key !== 'Escape') return;
    event.preventDefault();
    event.stopPropagation();
    set({ balance: balanceBefore.current });
    event.currentTarget.blur();
  };
  /** Ends the rename, not the form. */
  const nameKeys = (event: KeyboardEvent<HTMLInputElement>) => {
    const kept = endRename(event.key, draft.name, nameBefore.current);
    if (kept === null) return;
    event.preventDefault();
    event.stopPropagation();
    if (kept !== draft.name) set({ name: kept });
    event.currentTarget.blur();
  };

  return (
    <div className="detail-body wallet-form" role="form" aria-label={editing ? 'Edit wallet' : 'New wallet'} onKeyDown={keys}>
      <div className="detail-top">
        <button type="button" className="round-btn small phone-back" aria-label="Back" onClick={onClose}>
          <Glyph name="chevron-left" />
        </button>
        <h2 className="detail-name" style={{ flex: '1 1 auto', fontSize: 22 }}>
          {editing ? 'Edit wallet' : 'New wallet'}
        </h2>
      </div>
      <section className="wallet-face" aria-label="Card" style={{ '--wallet-tint': tint, '--wallet-ink': `var(--color-${walletInk(tintName)})`, '--finish-colour': tint } as CSSProperties}>
        <FinishLayer finish={draft.finish} />
        <div className="wallet-face-top">
          <WalletBadge wallet={linked} size={48} radius={14}>
            <span className="wallet-face-badge" data-icon={typeIcon(draft.type)} aria-hidden="true">
              <Glyph name={typeIcon(draft.type)} size={26} />
            </span>
          </WalletBadge>
          <div className="wallet-face-id">
            <label className="wallet-face-name">
              <input
                value={draft.name}
                aria-label="Wallet name"
                placeholder="Wallet name"
                maxLength={WALLET_NAME_MAX}
                autoComplete="off"
                spellCheck={false}
                onFocus={() => (nameBefore.current = draft.name)}
                onKeyDown={nameKeys}
                onChange={(event) => set({ name: event.target.value })}
              />
              <Glyph name="pencil-outline" size={18} className="wallet-face-pencil" />
            </label>
            <Select
              label="Type"
              className="wallet-face-pill press"
              value={draft.type}
              options={WALLET_TYPES.map((option) => ({ value: option.value as WalletType, label: option.label, lead: <Glyph name={option.icon} size={18} /> }))}
              onChange={(type) => set({ type })}
            >
              {typeLabel}
              <Glyph name="chevron-down" size={16} />
            </Select>
          </div>
          {editing ? (
            <span className="wallet-face-currency" aria-label={`Currency, ${draft.currency}. A wallet keeps its currency.`}>
              {draft.currency}
              <Glyph name="lock-outline" size={14} />
            </span>
          ) : (
            <Select
              label="Currency"
              className="wallet-face-currency wallet-face-pill press"
              align="end"
              value={draft.currency}
              options={(choices.some((choice) => choice.code === draft.currency) ? choices : [{ code: draft.currency, name: draft.currency }, ...choices]).map((choice) => ({
                value: choice.code,
                label: choice.name === choice.code ? choice.code : `${choice.code} ${choice.name}`,
              }))}
              onChange={(currency) => set({ currency, balance: fitTypedAmount(draft.balance, currency) })}
            >
              {draft.currency}
              <Glyph name="chevron-down" size={16} />
            </Select>
          )}
        </div>
        <label className="wallet-face-balance wallet-face-amount num" data-editing={editing || undefined}>
          {currencySymbol(draft.currency)}
          <AmountInput
            ref={balanceInput}
            currency={draft.currency}
            className="wallet-face-balance num"
            value={typingBalance ? draft.balance : groupThousands(draft.balance)}
            autoComplete="off"
            aria-label={`${editing ? 'Balance' : 'Starting balance'} in ${draft.currency}`}
            aria-invalid={!balanceOk || undefined}
            onFocus={() => {
              balanceBefore.current = draft.balance;
              setTypingBalance(true);
            }}
            onBlur={() => setTypingBalance(false)}
            onKeyDown={editing ? balanceKeys : undefined}
            onValue={(balance) => set({ balance })}
          />
          {editing && <Glyph name="pencil-outline" size={18} className="wallet-face-pencil" />}
        </label>
      </section>
      <div className="wallet-pick">
        <span id="wallet-colour-label" className="caps">
          Colour
        </span>
        <div className="wallet-rail wallet-colours" role="radiogroup" aria-labelledby="wallet-colour-label">
          {PICKABLE_WALLET_COLOURS.map((option) => (
            <button
              key={option.id}
              type="button"
              role="radio"
              aria-checked={option.id === pickedWalletColour(draft.colourId)}
              aria-label={option.label}
              className="wallet-swatch press"
              style={{ background: `var(--color-${option.tint})` }}
              onClick={() => set({ colourId: option.id })}
            />
          ))}
        </div>
      </div>
      <div className="wallet-pick">
        <span id="wallet-finish-label" className="caps">
          Finish
        </span>
        <RadioGroup
          aria-labelledby="wallet-finish-label"
          className="wallet-rail wallet-finishes"
          value={draft.finish}
          onValueChange={(next) => next && set({ finish: next as WalletFinish })}
          style={{ '--finish-colour': tint } as CSSProperties}
        >
          {walletFinishIds.map((id) => (
            <Radio key={id} value={id} aria-label={walletFinishes[id].name} className="wallet-finish-option press">
              <span className="wallet-finish-swatch">
                <FinishLayer finish={id} />
              </span>
              <span className="wallet-finish-name">{walletFinishes[id].name}</span>
            </Radio>
          ))}
        </RadioGroup>
      </div>
      {editing && (
        <p className="meta wallet-note">
          <Glyph name="bell-outline" size={16} />
          {alertsFrom ? `Alerts from ${alertsFrom} land here. Change the app on your phone.` : 'No bank alerts land here. Link a banking app on your phone.'}
        </p>
      )}
      <span style={{ flex: '1 1 auto' }} />
      <button type="button" className="btn btn-ink press wallet-save" disabled={!ready} onClick={onSave}>
        {editing ? 'Save changes' : 'Create wallet'}
        <span className="kbd kbd-on-ink">Enter</span>
      </button>
    </div>
  );
}
