import { placeColumns, placeLabel, type PlaceColumns } from '@repo/core';
import type {
  EntryLocation,
  TransactionLocationSnapshot,
} from '@/lib/transactions/prefetch-location';
import { deviceCalendar } from '@/lib/dates/device-calendar';

export type EntryPlace =
  | { kind: 'auto' }
  | { kind: 'chosen'; place: TransactionLocationSnapshot }
  /** Still the phone's position, so it obeys `phoneAllowed`. */
  | { kind: 'here'; name: string }
  | { kind: 'off' };

export const AUTO_PLACE: EntryPlace = { kind: 'auto' };

export type PlacePick =
  | { kind: 'chosen'; place: TransactionLocationSnapshot; shop: string | null }
  | { kind: 'off' };

export type EntryPlaceInput = {
  place: EntryPlace;
  here: EntryLocation;
  /** False for a wallet whose app has location off: the phone's position is never saved. */
  phoneAllowed: boolean;
};

/** Only entries dated today, so a receipt scanned at home for last week's dinner is not pinned at home. */
export function phoneMayLocate(
  wallet: { recordLocation?: boolean } | null | undefined,
  localDate: string,
  today: string = deviceCalendar.dayKey(new Date()),
): boolean {
  return wallet?.recordLocation !== false && localDate === today;
}

export function savedLocation({
  place,
  here,
  phoneAllowed,
}: EntryPlaceInput): TransactionLocationSnapshot | null {
  switch (place.kind) {
    case 'off':
      return null;
    case 'chosen':
      return place.place;
    case 'here':
      return phoneAllowed && here.status === 'found' ? { ...here.location, name: place.name } : null;
    case 'auto':
      return phoneAllowed && here.status === 'found' ? here.location : null;
  }
}

export function locationColumns(
  input: EntryPlaceInput,
  note: string,
): PlaceColumns {
  return placeColumns(savedLocation(input), {
    phone: input.phoneAllowed && input.here.status === 'found' ? input.here.location : null,
    note,
  });
}

export type LocationFieldState =
  | { kind: 'finding' }
  | { kind: 'place'; name: string }
  | { kind: 'empty' }
  | { kind: 'off' };

export function locationFieldState(input: EntryPlaceInput): LocationFieldState {
  if (input.place.kind === 'off') return { kind: 'off' };
  if (
    input.place.kind === 'auto' &&
    input.phoneAllowed &&
    input.here.status === 'finding'
  )
    return { kind: 'finding' };
  const location = savedLocation(input);
  return location
    ? { kind: 'place', name: placeLabel(location.name)?.name ?? 'Pinned place' }
    : { kind: 'empty' };
}

export function suggestionSpot(
  input: EntryPlaceInput,
): TransactionLocationSnapshot | null {
  return input.place.kind === 'auto' ? savedLocation(input) : null;
}

export function applyPlacePick(
  pick: PlacePick,
  note: string,
): { place: EntryPlace; note: string } {
  if (pick.kind === 'off') return { place: { kind: 'off' }, note };
  return {
    place: { kind: 'chosen', place: pick.place },
    note: !note.trim() && pick.shop ? pick.shop : note,
  };
}
