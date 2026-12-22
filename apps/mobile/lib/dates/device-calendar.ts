import { createCalendar } from '@repo/core';

/** The phone's IANA zone, read at each call: the one place the app asks it. */
export function deviceZone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
}

export const deviceCalendar = createCalendar(deviceZone());
