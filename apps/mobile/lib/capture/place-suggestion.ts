import type { CurrencyCode, MerchantAlias } from '@repo/types';

import {
  merchantKey,
  merchantName,
  distanceM,
  groupPlaces,
  isAtPlace,
  type LatLng,
  type Place,
  type FinanceTransaction,
} from '@repo/core';
import { deviceCalendar } from '@/lib/dates/device-calendar';

export type PlaceSuggestion = {
  merchant: string;
  categoryId: string | null;
};

export type PlaceSuggestionInput = {
  transactions: readonly FinanceTransaction[];
  here: LatLng;
  currency: CurrencyCode;
  activeCategoryIds: ReadonlySet<string>;
  locationOffWalletIds: ReadonlySet<string>;
  aliases: readonly Pick<MerchantAlias, 'rawKey' | 'displayName'>[];
};

/** Phone positions closer than this say nothing about which place is nearer. */
const SAME_DISTANCE_M = 10;

function usual<T>(values: readonly T[]): T | undefined {
  const counts = new Map<T, number>();
  for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1);
  let best: T | undefined;
  let bestCount = 0;
  for (const [value, count] of counts) {
    if (count > bestCount) {
      best = value;
      bestCount = count;
    }
  }
  return best;
}

/** Newest first, as `Place.transactions` holds them. */
function suggestionFrom(
  place: Place,
  input: PlaceSuggestionInput,
): PlaceSuggestion | null {
  const visits = place.transactions.flatMap((row) => {
    const name = merchantName(row.merchant, input.aliases)?.trim();
    if (!name) return [];
    return [
      {
        name,
        key: merchantKey(name) ?? name.toLowerCase(),
        categoryId: row.categoryId,
      },
    ];
  });
  const key = usual(visits.map((visit) => visit.key));
  const atMerchant = visits.filter((visit) => visit.key === key);
  if (!atMerchant.length) return null;
  return {
    merchant: atMerchant[0].name,
    categoryId:
      usual(
        atMerchant
          .map((visit) => visit.categoryId)
          .filter((id): id is string => !!id && input.activeCategoryIds.has(id)),
      ) ?? null,
  };
}

export function placeSuggestion(
  input: PlaceSuggestionInput,
): PlaceSuggestion | null {
  const rows = input.transactions.filter(
    (row) => !input.locationOffWalletIds.has(row.walletId),
  );
  const nearby = groupPlaces(rows, { currency: input.currency }, deviceCalendar)
    .filter((place) => isAtPlace(place, input.here))
    .map((place) => ({
      place,
      band: Math.round(distanceM(place, input.here) / SAME_DISTANCE_M),
    }))
    .sort(
      (a, b) =>
        a.band - b.band ||
        b.place.count - a.place.count ||
        b.place.transactions[0].transactionDate.localeCompare(
          a.place.transactions[0].transactionDate,
        ) ||
        a.place.id.localeCompare(b.place.id),
    );
  for (const { place } of nearby) {
    const suggestion = suggestionFrom(place, input);
    if (suggestion) return suggestion;
  }
  return null;
}
