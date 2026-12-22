import {
  merchantKey,
  OWN_COORDS,
  placeColumns,
  placeMemoriesFromRows,
  planRememberPlace,
  rememberedPlace,
  savedFromMemory,
  type PlaceChoice,
  type PlaceColumns,
  type PlaceMemoryRow,
  type SavedPlace,
} from '@repo/core';
import type { PlaceMemory } from '@repo/types';
import type { LocationSnapshot } from '@/lib/location/location-snapshot';
import { placeMemories$ } from '@/lib/store';
import { commit, planContext } from '@/lib/store/writes';

function memoryRows(): PlaceMemoryRow[] {
  return Object.values((placeMemories$.peek() ?? {}) as Record<string, PlaceMemoryRow | undefined>).filter(
    (row): row is PlaceMemoryRow => row != null,
  );
}

export function listPlaceMemories(userId: string): PlaceMemory[] {
  return placeMemoriesFromRows(placeMemories$.get() ?? {}, userId);
}

export async function rememberPlace(choice: PlaceChoice): Promise<void> {
  commit(planRememberPlace(memoryRows(), choice, await planContext()));
}

/** A remembered Google place is saved at the spot under its name, since nothing here asks Google for its coordinates. */
export function placeForCapture(
  userId: string | null,
  capture: { merchant: string | null; type: string | null },
  spot: LocationSnapshot,
): SavedPlace {
  const memory =
    userId && capture.type !== 'transfer'
      ? rememberedPlace(listPlaceMemories(userId), { spot, merchantKey: merchantKey(capture.merchant) })
      : null;
  return memory
    ? savedFromMemory(memory, spot, null)
    : { latitude: spot.latitude, longitude: spot.longitude, name: spot.name ?? null, coords: OWN_COORDS };
}

export function autoAddedPlaceColumns(
  userId: string | null,
  capture: { merchant: string | null; type: string | null },
  spot: LocationSnapshot | null | undefined,
): PlaceColumns {
  if (!spot) return { locationLatitude: null, locationLongitude: null, locationName: null };
  const saved = placeForCapture(userId, capture, spot);
  return placeColumns(saved, { phone: spot, note: saved.name ?? '' });
}
