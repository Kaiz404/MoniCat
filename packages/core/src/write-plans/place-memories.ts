import { distanceM, type LatLng } from '../read-model/places';
import { ANY_MERCHANT_M } from '../read-model/place-memories';
import { placeColumns, type SavedPlace } from './place-columns';
import { planned, type PlanContext, type Planned, type StoredRow } from './types';

/** A place memory as stored, soft-deleted rows included. */
export type PlaceMemoryRow = StoredRow<'place_memories'>;

/** A place the user picked for a capture: the merchant it came from and where the phone was. */
export type PlaceChoice = { merchantKey: string | null; spot: LatLng; place: SavedPlace };

/**
 * Remembers a place picked on the Review card, updating the memory for the same merchant at about the
 * same spot rather than adding a second. Google's coordinates are never kept: the place's coordinates
 * are stored only when they are the user's own, which `placeColumns` decides as it does for the payment.
 */
export function planRememberPlace(rows: readonly PlaceMemoryRow[], choice: PlaceChoice, ctx: PlanContext): Planned<{ id: string } | null> {
  const { merchantKey, spot, place } = choice;
  const columns = placeColumns(place, { phone: spot, note: place.name ?? '' });
  const own = columns.placeCoordsAt === null && columns.locationLatitude != null && columns.locationLongitude != null;
  const placeId = columns.placeId ?? null;
  if (!own && !placeId) return planned({}, null);
  const fields = {
    merchant_key: merchantKey,
    latitude: spot.latitude,
    longitude: spot.longitude,
    name: place.name?.trim() || null,
    place_latitude: own ? columns.locationLatitude! : null,
    place_longitude: own ? columns.locationLongitude! : null,
    place_id: placeId,
  };
  const same = rows
    .filter((row) => row.user_id === ctx.userId && !row.deleted && (row.merchant_key ?? null) === merchantKey)
    .map((row) => ({ row, metres: distanceM(row, spot) }))
    .filter(({ metres }) => metres <= ANY_MERCHANT_M)
    .sort((a, b) => a.metres - b.metres)[0]?.row;
  if (same) {
    return planned({ patch: [{ table: 'place_memories', id: same.id, patch: { ...fields, updated_at: ctx.now } }] }, { id: same.id });
  }
  const id = ctx.newId();
  return planned({ insert: [{ table: 'place_memories', row: { id, user_id: ctx.userId, ...fields, deleted: false } }] }, { id });
}
