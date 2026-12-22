import type { PlaceMemory } from '@repo/types';

import type { PlaceCoords, SavedPlace } from '../write-plans/place-columns';
import { distanceM, type LatLng } from './places';
import type { RawTable } from './projection';
import { isLiveRow } from './rows';

/** A memory from the same merchant this close to a new capture's spot is the place it happened. */
export const SAME_MERCHANT_M = 1000;
/** Any merchant's memory this close is the same shop, as for a till that alerts under a parent company. */
export const ANY_MERCHANT_M = 60;

const text = (value: unknown): string | null => (typeof value === 'string' && value !== '' ? value : null);
const number = (value: unknown): number | null => (typeof value === 'number' && Number.isFinite(value) ? value : null);

/** The user's live place memories. */
export function placeMemoriesFromRows(table: RawTable, userId: string | null): PlaceMemory[] {
  const memories: PlaceMemory[] = [];
  for (const row of Object.values(table)) {
    if (!isLiveRow(row) || row.user_id !== userId) continue;
    const latitude = number(row.latitude);
    const longitude = number(row.longitude);
    if (latitude === null || longitude === null) continue;
    const placeLatitude = number(row.place_latitude);
    const placeLongitude = number(row.place_longitude);
    const own = placeLatitude !== null && placeLongitude !== null;
    const placeId = text(row.place_id);
    if (!own && !placeId) continue;
    memories.push({
      id: row.id,
      userId: String(row.user_id),
      merchantKey: text(row.merchant_key),
      latitude,
      longitude,
      name: text(row.name),
      placeLatitude: own ? placeLatitude : null,
      placeLongitude: own ? placeLongitude : null,
      placeId,
      createdAt: text(row.created_at) ?? '',
      updatedAt: text(row.updated_at) ?? text(row.created_at) ?? '',
    });
  }
  return memories;
}

function nearest(memories: readonly PlaceMemory[], spot: LatLng, withinM: number): PlaceMemory | null {
  let best: { memory: PlaceMemory; metres: number } | null = null;
  for (const memory of memories) {
    const metres = distanceM(memory, spot);
    if (metres > withinM) continue;
    const closer = !best || metres < best.metres || (metres === best.metres && memory.updatedAt > best.memory.updatedAt);
    if (closer) best = { memory, metres };
  }
  return best?.memory ?? null;
}

/**
 * The place a new capture at `spot` from `merchantKey` takes from the user's earlier picks: the
 * nearest memory of the same merchant within 1 km, else the nearest of any merchant within 60 m.
 */
export function rememberedPlace(
  memories: readonly PlaceMemory[],
  capture: { spot: LatLng; merchantKey: string | null },
): PlaceMemory | null {
  const { spot, merchantKey } = capture;
  const same = merchantKey ? nearest(memories.filter((memory) => memory.merchantKey === merchantKey), spot, SAME_MERCHANT_M) : null;
  return same ?? nearest(memories, spot, ANY_MERCHANT_M);
}

/** Google's coordinates for a place, fetched now by its place ID. */
export type FetchedCoords = LatLng & { fetchedAt: string };

/**
 * The place a memory stands for. A memory of a Google place keeps no coordinates: with them
 * `fetched` again it is that place; without, it is the capture's own spot under the memory's name.
 */
export function savedFromMemory(memory: PlaceMemory, spot: LatLng, fetched: FetchedCoords | null): SavedPlace {
  if (memory.placeLatitude !== null && memory.placeLongitude !== null) {
    return { latitude: memory.placeLatitude, longitude: memory.placeLongitude, name: memory.name, coords: { source: 'own', placeId: memory.placeId } };
  }
  const coords: PlaceCoords =
    fetched && memory.placeId ? { source: 'google', placeId: memory.placeId, fetchedAt: fetched.fetchedAt } : { source: 'own', placeId: memory.placeId };
  const at = coords.source === 'google' && fetched ? fetched : spot;
  return { latitude: at.latitude, longitude: at.longitude, name: memory.name, coords };
}
