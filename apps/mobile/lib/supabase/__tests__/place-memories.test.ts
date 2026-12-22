import type { Observable } from '@legendapp/state';

import { autoAddedPlaceColumns, rememberPlace } from '@/lib/supabase/place-memories';

let mockNextId = 0;
jest.mock('expo-crypto', () => ({ randomUUID: () => `memory-${++mockNextId}` }));
jest.mock('@/lib/supabase/client', () => ({ getUserId: async () => 'user-1' }));
jest.mock('@/lib/store', () => {
  const { observable } = jest.requireActual('@legendapp/state');
  return { placeMemories$: observable({}) };
});

const { placeMemories$ } = jest.requireMock('@/lib/store') as {
  placeMemories$: Observable<Record<string, Record<string, unknown>>>;
};
const SPOT = { latitude: 3.1579, longitude: 101.7123, name: 'Jalan Ampang, Kuala Lumpur', capturedAt: '2026-12-22T03:00:00.000Z' };

const GRAB = { merchant: 'GRAB', type: 'expense' };

beforeEach(() => placeMemories$.set({}));

describe('a capture Moni adds with no review', () => {
  it('saves the spot the phone saw when nothing is remembered', () => {
    expect(autoAddedPlaceColumns('user-1', GRAB, SPOT)).toEqual({
      locationLatitude: 3.1579,
      locationLongitude: 101.7123,
      locationName: 'Jalan Ampang, Kuala Lumpur',
      placeId: null,
      placeCoordsAt: null,
    });
    expect(autoAddedPlaceColumns('user-1', GRAB, null)).toEqual({
      locationLatitude: null,
      locationLongitude: null,
      locationName: null,
    });
  });

  it('saves the place picked for this merchant near here before', async () => {
    await rememberPlace({
      merchantKey: 'grab',
      spot: SPOT,
      place: { latitude: 3.1585, longitude: 101.7175, name: 'Nasi Kandar Pelita', coords: { source: 'own', placeId: null } },
    });
    expect(autoAddedPlaceColumns('user-1', { merchant: 'GRAB* A-12XY', type: 'expense' }, { ...SPOT, latitude: 3.1583 })).toEqual({
      locationLatitude: 3.1585,
      locationLongitude: 101.7175,
      locationName: 'Nasi Kandar Pelita',
      placeId: null,
      placeCoordsAt: null,
    });
    expect(autoAddedPlaceColumns('user-1', { merchant: null, type: 'transfer' }, { ...SPOT, latitude: 3.1583 })).toMatchObject({
      locationLatitude: 3.1583,
      locationName: 'Jalan Ampang, Kuala Lumpur',
    });
  });

  it("saves a remembered Google place at the phone's spot, under its name and place ID", async () => {
    await rememberPlace({
      merchantKey: 'grab',
      spot: SPOT,
      place: {
        latitude: 3.17,
        longitude: 101.7175,
        name: 'Nasi Kandar Pelita',
        coords: { source: 'google', placeId: 'ChIJpelita', fetchedAt: '2026-12-22T02:00:00.000Z' },
      },
    });
    expect(autoAddedPlaceColumns('user-1', GRAB, SPOT)).toEqual({
      locationLatitude: 3.1579,
      locationLongitude: 101.7123,
      locationName: 'Nasi Kandar Pelita',
      placeId: 'ChIJpelita',
      placeCoordsAt: null,
    });
  });
});
