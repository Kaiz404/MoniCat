'use client';

import {
  Combobox,
  ComboboxContent,
  ComboboxCreate,
  ComboboxInput,
  ComboboxItem,
  ComboboxItemIndicator,
  ComboboxList,
  ComboboxTrigger,
} from '@ui-sdk/react/combobox';
import { MERCHANT_COPY, pluralGrouped, type MerchantChoice } from '@repo/core';
import { useRef, useState, type ReactNode } from 'react';
import '@/components/controls/controls.css';
import { Icon } from '@/components/icon';
import { Bubble, Glyph } from '@/components/ledger/glyph';
import './merchants.css';

/** The longest name a merchant can have. */
const NAME_MAX = 100;
const NONE = '';

type MerchantPick = { name: string | null; always: boolean };

/** Who a payment is with. A pick closes the list, so the Always box, when there is one, is set first. */
export function MerchantPicker({
  type,
  choices,
  chosen,
  name,
  always,
  colorOf,
  disabled,
  className,
  onPick,
  children,
}: {
  type: 'expense' | 'income';
  choices: readonly MerchantChoice[];
  chosen: string | null;
  /** The merchant now, as the trigger reads it. */
  name: string | null;
  /** The bank's code, when its alerts can all take the name; `on` is where the box starts. */
  always: { code: string; on: boolean } | null;
  colorOf: (categoryId: string | null) => string | null;
  disabled?: boolean;
  className: string;
  onPick: (pick: MerchantPick) => void;
  children: ReactNode;
}) {
  const copy = MERCHANT_COPY[type];
  const [button, setButton] = useState<HTMLButtonElement | null>(null);
  const [query, setQuery] = useState('');
  const [every, setEvery] = useState(false);
  const answered = useRef(false);
  const pick = (picked: string | null) => {
    answered.current = true;
    onPick({ name: picked, always: picked !== null && always !== null && every });
  };
  return (
    <Combobox<string>
      value={chosen}
      disabled={disabled}
      query={query}
      onQueryChange={setQuery}
      autoHighlight
      itemToLabel={(id) => choices.find((choice) => choice.id === id)?.name ?? ''}
      onValueChange={(id, details) => {
        if (details.reason !== 'item-press' || id === null) return;
        pick(id === NONE ? null : (choices.find((choice) => choice.id === id)?.name ?? null));
      }}
      onOpenChange={(open, details) => {
        if (!open) {
          // Esc closes this list only, never the pane or page under it.
          if (details.reason === 'escape-key') details.event?.stopPropagation();
          // Pressing the merchant it already has changes no value, yet may still mean Always.
          if (details.reason === 'item-press' && !answered.current) pick(name);
          return;
        }
        answered.current = false;
        setQuery('');
        setEvery(always?.on ?? false);
      }}
      onOpenChangeComplete={(open) => !open && button?.focus()}
    >
      <ComboboxTrigger ref={setButton} className={`select-trigger ${className}`} aria-label={`${copy.label}: ${name ?? 'none'}`}>
        {children}
      </ComboboxTrigger>
      <ComboboxContent
        anchor={button}
        aria-label={copy.ask}
        align="end"
        sideOffset={6}
        collisionPadding={8}
        className="popover popover-select merchant-pop"
        // The screen's own keys hear nothing from in here but Esc, which ui-sdk takes on the document.
        onKeyDown={(event) => event.key !== 'Escape' && event.stopPropagation()}
      >
        <label className="merchant-search">
          <Glyph name="magnify" size={18} />
          <ComboboxInput autoFocus aria-label={copy.search} placeholder={copy.search} maxLength={NAME_MAX} />
        </label>
        <ComboboxList className="merchant-list">
          {choices.map((choice) => (
            <ComboboxItem key={choice.id} value={choice.id} label={choice.name} className="popover-row">
              <Bubble mdi icon="storefront-outline" color={colorOf(choice.categoryId)} size={28} glyph={15} />
              <span className="popover-row-text">{choice.name}</span>
              {choice.payments > 0 && <span className="meta num">{pluralGrouped(choice.payments, 'payment')}</span>}
              <ComboboxItemIndicator className="popover-tick">
                <Icon name="check" size={18} />
              </ComboboxItemIndicator>
            </ComboboxItem>
          ))}
          <ComboboxCreate className="popover-row popover-action" onCreate={(typed) => pick(typed.trim())}>
            {(state) => (
              <>
                <span className="mini-bubble">
                  <Icon name="plus" size={16} />
                </span>
                <span className="popover-row-text">Add “{state.query.trim()}”</span>
              </>
            )}
          </ComboboxCreate>
          {chosen !== null && !query.trim() && (
            <ComboboxItem value={NONE} label="Leave it empty" className="popover-row popover-action">
              <span className="mini-bubble">
                <Icon name="close" size={16} />
              </span>
              <span className="popover-row-text">Leave it empty</span>
            </ComboboxItem>
          )}
        </ComboboxList>
        {always && (
          <button type="button" role="checkbox" className="merchant-always press" aria-checked={every} onClick={() => setEvery(!every)}>
            <span className="merchant-check">
              <Icon name="check" size={14} />
            </span>
            <span>Always for {always.code}</span>
          </button>
        )}
      </ComboboxContent>
    </Combobox>
  );
}
