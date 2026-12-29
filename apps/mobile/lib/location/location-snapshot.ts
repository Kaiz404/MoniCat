import * as Location from 'expo-location';

import { placeName } from '@/lib/transactions/prefetch-location';
import { within } from '@/lib/within';

export type LocationSnapshot = {
  latitude: number;
  longitude: number;
  name: string | null;
  capturedAt: string;
};

/** Android stops the capture task after 15 s and may freeze the process before then. */
export const HEADLESS_LOCATION_TIMEOUT_MS = 3000;
const LAST_KNOWN_MAX_AGE_MS = 5 * 60_000;

/** With no screen up, Android hands out a position only to an app allowed all the time. */
async function headlessPosition(): Promise<LocationSnapshot | null> {
  const permission = await Location.getBackgroundPermissionsAsync();
  if (permission.status !== 'granted') {
    console.log('[NotifCapture] location skipped: not allowed all the time');
    return null;
  }
  const started = Date.now();
  const lastKnown = await Location.getLastKnownPositionAsync({ maxAge: LAST_KNOWN_MAX_AGE_MS });
  const position =
    lastKnown ?? (await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }));
  console.log(
    '[NotifCapture] location found:',
    lastKnown ? 'last known' : 'fresh fix',
    `${Date.now() - started} ms`,
    `age ${Date.now() - position.timestamp} ms`,
    `accuracy ${Math.round(position.coords.accuracy ?? -1)} m`,
  );
  return {
    latitude: position.coords.latitude,
    longitude: position.coords.longitude,
    name: null,
    capturedAt: new Date().toISOString(),
  };
}

/**
 * For a capture with no screen up: never asks for permission, never waits on the network for a place
 * name, and gives up after `HEADLESS_LOCATION_TIMEOUT_MS`.
 */
export async function captureHeadlessLocationSnapshot(): Promise<LocationSnapshot | null> {
  const position = headlessPosition().catch((e: unknown) => {
    console.log('[NotifCapture] location skipped:', e instanceof Error ? e.message : String(e));
    return null;
  });
  return within(HEADLESS_LOCATION_TIMEOUT_MS, position, () =>
    console.log(`[NotifCapture] location skipped: no fix in ${HEADLESS_LOCATION_TIMEOUT_MS} ms`),
  );
}

export async function captureLocationSnapshot(): Promise<LocationSnapshot | null> {
  try {
    const permission = await Location.getForegroundPermissionsAsync();
    if (permission.status !== 'granted') return null;

    const { coords } = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
    const { latitude, longitude } = coords;
    const name = await placeName({ latitude, longitude });
    return { latitude, longitude, name, capturedAt: new Date().toISOString() };
  } catch {
    return null;
  }
}
