import { useMemo, useState } from 'react';
import {
  ACTIVITY_KIND_LABELS,
  allTimeRange,
  rangeLabel,
  walletChoices,
  type ActivityKind,
  type ActivityRange,
  type FinanceTransaction,
  type CategoryListRow,
  type FinanceWallet,
  type RowLookups,
} from '@repo/core';
import type { MapFilters } from '@repo/types';

import { FilterRow } from '@/components/activity/filter-row';
import { deviceCalendar } from '@/lib/dates/device-calendar';
import { pickActivityRange } from '@/lib/sheet/pick-date';
import { toCategoryTiles } from '@/lib/sheet/category-tiles';
import { openSheet } from '@/lib/sheet/sheet-store';

type Sources = {
  transactions: readonly FinanceTransaction[];
  categories: readonly CategoryListRow[];
  wallets: readonly FinanceWallet[];
  currency: string;
  lookups: RowLookups;
};

export function useActivityFilters({
  categories, wallets, currency, lookups, transactions,
}: Sources) {
  const now = new Date();
  const [kind, setKind] = useState<ActivityKind>('all');
  const [walletIds, setWalletIds] = useState<readonly string[]>([]);
  const [categoryIds, setCategoryIds] = useState<readonly string[]>([]);
  const [range, setRange] = useState<ActivityRange | null>(null);
  const shownWalletIds = useMemo(
    () =>
      walletIds.filter((id) =>
        wallets.some((wallet) => wallet.id === id),
      ),
    [walletIds, wallets],
  );
  const walletLabel =
    shownWalletIds.length === 0
      ? 'All wallets'
      : shownWalletIds.length === 1
        ? lookups.walletNames[shownWalletIds[0]]
        : `${shownWalletIds.length} wallets`;
  const categoryTiles = useMemo(
    () =>
      toCategoryTiles(
        categories.filter((category) => category.isActive && (kind === 'all' || category.type === kind)),
        [],
        currency,
      ),
    [categories, kind, currency],
  );
  const shownCategories = useMemo(
    () => categoryTiles.filter((tile) => categoryIds.includes(tile.id)),
    [categoryTiles, categoryIds],
  );
  const categoryLabel =
    shownCategories.length === 0
      ? 'All categories'
      : shownCategories.length === 1
        ? shownCategories[0].name
        : `${shownCategories.length} categories`;
  const pickKind = async () => {
    const picked = await openSheet({
      kind: 'activityKind',
      selected: kind,
    });
    if (picked) setKind(picked);
  };

  const pickWallet = async () => {
    const picked = await openSheet({
      kind: 'wallets',
      title: 'Show wallets',
      wallets: walletChoices(wallets, currency).map((wallet) => ({
        id: wallet.id,
        name: wallet.name,
        currency: wallet.currency,
        type: wallet.type,
        icon: wallet.icon,
        color: wallet.color,
        cardStyleId: wallet.cardStyleId,
      })),
      selectedIds: shownWalletIds,
    });
    if (picked) setWalletIds(picked.walletIds);
  };

  const pickCategories = async () => {
    const picked = await openSheet({
      kind: 'categories',
      title: 'Show categories',
      currency,
      categories: categoryTiles,
      selectedIds: shownCategories.map((tile) => tile.id),
    });
    if (picked) setCategoryIds(picked.categoryIds);
  };

  const pickRange = async () => {
    const picked = await pickActivityRange(
      range,
      allTimeRange(transactions, new Date(), deviceCalendar),
    );
    if (picked) setRange(picked.range);
  };

  const filters = useMemo<MapFilters>(() => ({
    kind,
    range,
    walletIds: shownWalletIds,
    categoryIds: shownCategories.map((tile) => tile.id),
  }), [kind, range, shownWalletIds, shownCategories]);
  const row = (
    <FilterRow
      rangeLabel={
        range
          ? rangeLabel(range, now, deviceCalendar)
          : 'All time'
      }
      rangeActive={range !== null}
      onRange={() => void pickRange()}
      onClearRange={() => setRange(null)}
      kindLabel={ACTIVITY_KIND_LABELS[kind]}
      kindActive={kind !== 'all'}
      onKind={() => void pickKind()}
      walletLabel={walletLabel}
      walletActive={shownWalletIds.length > 0}
      onWallet={() => void pickWallet()}
      category={
        categoryTiles.length
          ? {
              label: categoryLabel,
              active: shownCategories.length > 0,
              onPress: () => void pickCategories(),
            }
          : null
      }
    />
  );
  return { filters, row };
}
