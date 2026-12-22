import { describe, expect, it } from 'vitest';

import { planRememberPlace, type PlaceMemoryRow } from '../place-memories';

const NOW = '2026-12-22T03:00:00.000Z';
const ctx = () => ({ userId: 'user-1', now: NOW, newId: () => 'new-1' });
const SPOT = { latitude: 3.1579, longitude: 101.7123 };
const OWN = { latitude: 3.158, longitude: 101.7125, name: 'Village Park', coords: { source: 'own', placeId: null } } as const;
const GOOGLE_FAR = {
  latitude: 3.17,
  longitude: 101.7123,
  name: 'Village Park',
  coords: { source: 'google', placeId: 'ChIJvillage', fetchedAt: '2026-12-22T02:59:00.000Z' },
} as const;

function row(id: string, over: Partial<PlaceMemoryRow> = {}): PlaceMemoryRow {
  return {
    id,
    user_id: 'user-1',
    merchant_key: 'grab',
    latitude: 3.1579,
    longitude: 101.7123,
    name: 'Old name',
    place_latitude: 3.1579,
    place_longitude: 101.7123,
    place_id: null,
    deleted: false,
    created_at: '2026-12-01T00:00:00.000Z',
    updated_at: '2026-12-01T00:00:00.000Z',
    ...over,
  };
}

describe('planRememberPlace', () => {
  it("remembers the user's own place with its coordinates", () => {
    expect(planRememberPlace([], { merchantKey: 'grab', spot: SPOT, place: OWN }, ctx())).toEqual({
      kind: 'writes',
      writes: {
        insert: [
          {
            table: 'place_memories',
            row: {
              id: 'new-1',
              user_id: 'user-1',
              merchant_key: 'grab',
              latitude: 3.1579,
              longitude: 101.7123,
              name: 'Village Park',
              place_latitude: 3.158,
              place_longitude: 101.7125,
              place_id: null,
              deleted: false,
            },
          },
        ],
        patch: [],
        softDelete: [],
      },
      result: { id: 'new-1' },
    });
  });

  it("keeps only the place ID of a Google place away from the phone, never Google's coordinates", () => {
    const plan = planRememberPlace([], { merchantKey: 'grab', spot: SPOT, place: GOOGLE_FAR }, ctx());
    expect(plan.kind === 'writes' && plan.writes.insert[0]!.row).toMatchObject({
      place_latitude: null,
      place_longitude: null,
      place_id: 'ChIJvillage',
    });
  });

  it("keeps the phone's spot for a Google place within 150 m, as the payment does", () => {
    const near = { ...GOOGLE_FAR, latitude: 3.158 };
    const plan = planRememberPlace([], { merchantKey: 'grab', spot: SPOT, place: near }, ctx());
    expect(plan.kind === 'writes' && plan.writes.insert[0]!.row).toMatchObject({
      place_latitude: 3.1579,
      place_longitude: 101.7123,
      place_id: 'ChIJvillage',
    });
  });

  it('updates the memory for the same merchant at about the same spot', () => {
    const rows = [row('same', { latitude: 3.1582 }), row('other', { merchant_key: 'tng digital' })];
    expect(planRememberPlace(rows, { merchantKey: 'grab', spot: SPOT, place: OWN }, ctx())).toEqual({
      kind: 'writes',
      writes: {
        insert: [],
        patch: [
          {
            table: 'place_memories',
            id: 'same',
            patch: {
              merchant_key: 'grab',
              latitude: 3.1579,
              longitude: 101.7123,
              name: 'Village Park',
              place_latitude: 3.158,
              place_longitude: 101.7125,
              place_id: null,
              updated_at: NOW,
            },
          },
        ],
        softDelete: [],
      },
      result: { id: 'same' },
    });
  });

  it('adds a second memory for the same merchant somewhere else, or one forgotten', () => {
    const rows = [row('across', { latitude: 3.1587 }), row('gone', { deleted: true })];
    const plan = planRememberPlace(rows, { merchantKey: 'grab', spot: SPOT, place: OWN }, ctx());
    expect(plan.kind === 'writes' && plan.writes.insert.map((write) => write.row.id)).toEqual(['new-1']);
  });
});
