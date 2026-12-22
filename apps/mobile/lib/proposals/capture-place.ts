import type { PlaceMemory, ProposedTransaction } from '@repo/types';
import {
  merchantKey,
  OWN_COORDS,
  placeLabel,
  rememberedPlace,
  savedFromMemory,
  type FetchedCoords,
  type SavedPlace,
} from '@repo/core';
import { useCallback, useEffect, useRef, useState } from 'react';

import { getProposalLocationSnapshot } from '@/lib/ai/proposal-location-cache';
import type { PlacePick } from '@/lib/capture/entry-place';
import type { LocationSnapshot } from '@/lib/location/location-snapshot';
import { getPlacesClient } from '@/lib/places/client';
import { placeName } from '@/lib/transactions/prefetch-location';

/** The device geocoder's answer for a capture saved with coordinates only: a name, or none found. */
type Named = Record<string, string | null>;
/** Google's coordinates for a remembered place, by place ID: null when Google had no answer. */
type Fetched = Record<string, FetchedCoords | null>;

/**
 * Where a capture happened, as the Review card says it: "Jaya Grocer, Petaling Jaya". A spot saved
 * without a name reads "Finding the street" while the geocoder looks, then its name or "Pinned place".
 * Null when the capture has no place.
 */
export function capturePlaceLine(
  snapshot: Pick<LocationSnapshot, 'name'> | null,
  geocoded: string | null | undefined,
): string | null {
  if (!snapshot) return null;
  const label = placeLabel(snapshot.name ?? geocoded ?? null);
  if (label) return label.area ? `${label.name}, ${label.area}` : label.name;
  return geocoded === undefined && !snapshot.name ? 'Finding the street' : 'Pinned place';
}

/**
 * Where a capture happened: the line the card reads, the spot its map centres on, and the place
 * Approve saves. `picked` on this card, `remembered` from an earlier pick near this spot, or `spot`,
 * where the phone was when the capture came in.
 */
export type CapturePlace = {
  line: string;
  latitude: number;
  longitude: number;
  saved: SavedPlace;
  from: 'spot' | 'picked' | 'remembered';
};

function placeOf(saved: SavedPlace, line: string, from: CapturePlace['from']): CapturePlace {
  return { line, latitude: saved.latitude, longitude: saved.longitude, saved, from };
}

/** The earlier pick a capture takes its place from. A transfer has no shop to remember. */
function memoryFor(proposal: ProposedTransaction, spot: LocationSnapshot, memories: readonly PlaceMemory[]) {
  if (proposal.type === 'transfer') return null;
  return rememberedPlace(memories, { spot, merchantKey: merchantKey(proposal.merchant) });
}

/**
 * The place for each card the deck shows: the user's pick on the card, else a place they picked for
 * this merchant near here before, else the phone's spot, named by the geocoder when it came without one.
 */
export function useCapturePlaces(
  shown: readonly (ProposedTransaction | undefined)[],
  picks: Readonly<Record<string, PlacePick | undefined>>,
  memories: readonly PlaceMemory[],
) {
  const [named, setNamed] = useState<Named>({});
  const [fetched, setFetched] = useState<Fetched>({});
  const asked = useRef(new Set<string>());
  const live = shown.filter((proposal): proposal is ProposedTransaction => !!proposal);
  const ids = live.map((proposal) => proposal.id).join(' ');

  useEffect(() => {
    for (const proposal of live) {
      const snapshot = getProposalLocationSnapshot(proposal.id);
      if (!snapshot) continue;
      const memory = memoryFor(proposal, snapshot, memories);
      const placeId = memory && memory.placeLatitude === null ? memory.placeId : null;
      if (placeId && !asked.current.has(placeId)) {
        asked.current.add(placeId);
        void getPlacesClient()
          .details({ placeId, sessionToken: null })
          .then((result) =>
            setFetched((all) => ({
              ...all,
              [placeId]:
                result.status === 'ok'
                  ? { latitude: result.place.latitude, longitude: result.place.longitude, fetchedAt: new Date().toISOString() }
                  : null,
            })),
          );
      }
      if (memory || snapshot.name || asked.current.has(proposal.id)) continue;
      asked.current.add(proposal.id);
      void placeName(snapshot).then((name) => setNamed((all) => ({ ...all, [proposal.id]: name })));
    }
    // `ids` stands for the cards shown; the proposals themselves are new objects every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ids, memories]);

  return useCallback(
    (proposal: ProposedTransaction): CapturePlace | null => {
      const pick = picks[proposal.id];
      if (pick?.kind === 'off') return null;
      if (pick?.kind === 'chosen') {
        return placeOf(pick.place, capturePlaceLine(pick.place, null)!, 'picked');
      }
      const snapshot = getProposalLocationSnapshot(proposal.id);
      if (!snapshot) return null;
      const memory = memoryFor(proposal, snapshot, memories);
      if (memory) {
        const saved = savedFromMemory(memory, snapshot, memory.placeId ? (fetched[memory.placeId] ?? null) : null);
        return placeOf(saved, capturePlaceLine(saved, null)!, 'remembered');
      }
      const line = capturePlaceLine(snapshot, named[proposal.id]);
      if (!line) return null;
      return placeOf(
        { latitude: snapshot.latitude, longitude: snapshot.longitude, name: snapshot.name ?? null, coords: OWN_COORDS },
        line,
        'spot',
      );
    },
    [picks, memories, named, fetched],
  );
}
