import type { PlaceMemory } from '@repo/types';
import { describe, expect, it } from 'vitest';

import { placeMemoriesFromRows, rememberedPlace, savedFromMemory } from '../place-memories';

const SPOT = { latitude: 3.1579, longitude: 101.7123 };

function memory(id: string, over: Partial<PlaceMemory> = {}): PlaceMemory {
  return {
    id,
    userId: 'user-1',
    merchantKey: 'grab',
    latitude: SPOT.latitude,
    longitude: SPOT.longitude,
    name: 'Village Park',
    placeLatitude: 3.158,
    placeLongitude: 101.7125,
    placeId: null,
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
    ...over,
  };
}

describe('rememberedPlace', () => {
  it("takes the same merchant's memory up to 1 km away, the nearest first", () => {
    const far = memory('far', { latitude: 3.1659 });
    const near = memory('near', { latitude: 3.1619 });
    expect(rememberedPlace([far, near], { spot: SPOT, merchantKey: 'grab' })?.id).toBe('near');
    expect(rememberedPlace([far], { spot: SPOT, merchantKey: 'grab' })?.id).toBe('far');
  });

  it("passes over the same merchant's memory more than 1 km away", () => {
    expect(rememberedPlace([memory('far', { latitude: 3.1674 })], { spot: SPOT, merchantKey: 'grab' })).toBeNull();
  });

  it("prefers the same merchant's memory over another merchant's nearer one", () => {
    const other = memory('other', { merchantKey: 'tng digital' });
    const same = memory('same', { latitude: 3.1619 });
    expect(rememberedPlace([other, same], { spot: SPOT, merchantKey: 'grab' })?.id).toBe('same');
  });

  it("falls back to any merchant's memory within 60 m", () => {
    const close = memory('close', { merchantKey: 'tng digital', latitude: 3.1582 });
    const across = memory('across', { merchantKey: 'tng digital', latitude: 3.1587 });
    expect(rememberedPlace([close, across], { spot: SPOT, merchantKey: 'grab' })?.id).toBe('close');
    expect(rememberedPlace([across], { spot: SPOT, merchantKey: 'grab' })).toBeNull();
    expect(rememberedPlace([close], { spot: SPOT, merchantKey: null })?.id).toBe('close');
  });

  it('takes the newest of two memories at the same spot', () => {
    const old = memory('old');
    const fresh = memory('fresh', { updatedAt: '2026-12-10T00:00:00.000Z' });
    expect(rememberedPlace([old, fresh], { spot: SPOT, merchantKey: 'grab' })?.id).toBe('fresh');
  });

  it('has nothing to offer with no memories', () => {
    expect(rememberedPlace([], { spot: SPOT, merchantKey: 'grab' })).toBeNull();
  });
});

describe('savedFromMemory', () => {
  it("is the memory's own place, with its place ID", () => {
    expect(savedFromMemory(memory('m', { placeId: 'ChIJvillage' }), SPOT, null)).toEqual({
      latitude: 3.158,
      longitude: 101.7125,
      name: 'Village Park',
      coords: { source: 'own', placeId: 'ChIJvillage' },
    });
  });

  it("is a Google place at Google's coordinates fetched again", () => {
    const google = memory('m', { placeLatitude: null, placeLongitude: null, placeId: 'ChIJvillage' });
    expect(savedFromMemory(google, SPOT, { latitude: 3.17, longitude: 101.72, fetchedAt: '2026-12-22T03:00:00.000Z' })).toEqual({
      latitude: 3.17,
      longitude: 101.72,
      name: 'Village Park',
      coords: { source: 'google', placeId: 'ChIJvillage', fetchedAt: '2026-12-22T03:00:00.000Z' },
    });
  });

  it("is the capture's own spot under the memory's name until Google answers", () => {
    const google = memory('m', { placeLatitude: null, placeLongitude: null, placeId: 'ChIJvillage' });
    expect(savedFromMemory(google, SPOT, null)).toEqual({
      latitude: 3.1579,
      longitude: 101.7123,
      name: 'Village Park',
      coords: { source: 'own', placeId: 'ChIJvillage' },
    });
  });
});

describe('placeMemoriesFromRows', () => {
  it("keeps the user's live memories with a place to stand for", () => {
    const row = (id: string, over: Record<string, unknown> = {}) => ({
      id,
      user_id: 'user-1',
      merchant_key: 'grab',
      latitude: 3.1579,
      longitude: 101.7123,
      name: 'Village Park',
      place_latitude: null,
      place_longitude: null,
      place_id: 'ChIJvillage',
      created_at: '2026-12-01T00:00:00.000Z',
      updated_at: '2026-12-02T00:00:00.000Z',
      deleted: false,
      ...over,
    });
    expect(
      placeMemoriesFromRows(
        {
          a: row('a'),
          gone: row('gone', { deleted: true }),
          theirs: row('theirs', { user_id: 'user-2' }),
          empty: row('empty', { place_id: null }),
        },
        'user-1',
      ),
    ).toEqual([
      {
        id: 'a',
        userId: 'user-1',
        merchantKey: 'grab',
        latitude: 3.1579,
        longitude: 101.7123,
        name: 'Village Park',
        placeLatitude: null,
        placeLongitude: null,
        placeId: 'ChIJvillage',
        createdAt: '2026-12-01T00:00:00.000Z',
        updatedAt: '2026-12-02T00:00:00.000Z',
      },
    ]);
  });
});
