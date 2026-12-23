'use client';

import {
  formatMoney,
  percentShares,
  shortDate,
  weekdayShort,
  type CategoryBreakdown,
  type DayKey,
  type MerchantSpend,
} from '@repo/core';
import { legacyColor, type MinorAmount } from '@repo/types';
import { useId, useLayoutEffect, useRef, useState } from 'react';
import { Bubble, Glyph } from '@/components/ledger/glyph';
import type { WalletLook } from './use-budget';
import './category-breakdown.css';

const LANDSCAPE = 'sidebar rail rail-one-column';

export function useBoxWidth<T extends HTMLElement>(initial: number) {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(initial);
  useLayoutEffect(() => {
    const observer = new ResizeObserver(([entry]) => {
      const next = Math.round(entry!.contentRect.width);
      if (next > 0) setWidth(next);
    });
    observer.observe(ref.current!);
    return () => observer.disconnect();
  }, []);
  return [ref, width] as const;
}

function payments(count: number): string {
  return `${count} ${count === 1 ? 'payment' : 'payments'}`;
}

/** The biggest five, then every other merchant on a click, in place. */
const TOP_MERCHANTS = 5;

function ByMerchant({ merchants, unnamedMinor, walletLook, currency }: { merchants: readonly MerchantSpend[]; unnamedMinor: number; walletLook: (walletId: string) => WalletLook; currency: string }) {
  const [all, setAll] = useState(false);
  const id = useId();
  const shares = percentShares([...merchants.map((merchant) => merchant.spentMinor), unnamedMinor]);
  const shown = all ? merchants : merchants.slice(0, TOP_MERCHANTS);
  const more = merchants.length - TOP_MERCHANTS;
  const restMinor = merchants.slice(shown.length).reduce((sum, merchant) => sum + merchant.spentMinor, 0);
  return (
    <div className="shares">
      <span className="caps">By merchant</span>
      <ul id={id}>
        {shown.map((merchant, index) => {
          const wallet = walletLook(merchant.walletId);
          return (
            <li key={merchant.name}>
              <Bubble mdi icon={wallet.icon} color={wallet.color} size={28} glyph={15} label={wallet.name} />
              <span className="share-text">
                <b className="share-name">{merchant.name}</b>
                <span className="share-meta">{payments(merchant.payments)}</span>
              </span>
              <span className="num share-pct">{shares[index]}%</span>
              <span className="num share-amount">{formatMoney(merchant.spentMinor, currency)}</span>
            </li>
          );
        })}
        {unnamedMinor > 0 && (
          <li className="share-rest">
            <span className="share-text">
              <span className="share-name">{merchants.length ? 'Other' : 'No merchant'}</span>
            </span>
            <span className="num share-amount">{formatMoney(unnamedMinor, currency)}</span>
          </li>
        )}
      </ul>
      {more > 0 && (
        <button type="button" className="share-more press" aria-expanded={all} aria-controls={id} onClick={() => setAll(!all)}>
          {all ? 'Show fewer' : `${more} more ${more === 1 ? 'place' : 'places'}`}
          <Glyph name={all ? 'chevron-up' : 'chevron-down'} size={18} />
          {!all && <span className="num share-amount">{formatMoney(restMinor, currency)}</span>}
        </button>
      )}
    </div>
  );
}

export function BreakdownSections({
  breakdown,
  merchants,
  biggest,
  walletLook,
  monthDays,
  currency,
}: {
  breakdown: CategoryBreakdown;
  merchants: readonly MerchantSpend[];
  biggest: { amountMinor: MinorAmount; day: DayKey } | null;
  walletLook: (walletId: string) => WalletLook;
  monthDays: number;
  currency: string;
}) {
  if (!breakdown.payments) return null;
  const walletShares = percentShares(breakdown.wallets.map((wallet) => wallet.spentMinor));
  return (
    <div className="detail-rule share-cols">
      <ByMerchant merchants={merchants} unnamedMinor={breakdown.otherMinor} walletLook={walletLook} currency={currency} />
      <div className="shares" data-only={LANDSCAPE}>
        <span className="caps">By wallet</span>
        <span className="wallet-split" aria-hidden="true">
          {breakdown.wallets.map((wallet) => (
            <span key={wallet.key} style={{ flexGrow: wallet.spentMinor, background: legacyColor(walletLook(wallet.key).color) ?? 'var(--color-sand)' }} />
          ))}
        </span>
        <ul>
          {breakdown.wallets.map((wallet, index) => {
            const look = walletLook(wallet.key);
            return (
              <li key={wallet.key}>
                <Bubble icon={look.icon} color={look.color} size={28} glyph={15} />
                <span className="share-text">
                  <b className="share-name">{look.name}</b>
                </span>
                <span className="num share-pct">{walletShares[index]}%</span>
                <span className="num share-amount">{formatMoney(wallet.spentMinor, currency)}</span>
              </li>
            );
          })}
        </ul>
        <dl className="share-stats">
          <div>
            <dt>Days with spending</dt>
            <dd className="num">
              {breakdown.daysWithSpending} of {monthDays}
            </dd>
          </div>
          {breakdown.perPaymentMinor !== null && (
            <div>
              <dt>Average a payment</dt>
              <dd className="num">{formatMoney(breakdown.perPaymentMinor, currency)}</dd>
            </div>
          )}
          {biggest && (
            <div>
              <dt>Biggest</dt>
              <dd className="num">
                {formatMoney(biggest.amountMinor, currency)}, {weekdayShort(biggest.day)} {shortDate(biggest.day)}
              </dd>
            </div>
          )}
        </dl>
      </div>
    </div>
  );
}
