import { clockTime } from '@repo/core';
import { deviceCalendar } from '@/lib/dates/device-calendar';

export function chatTime(iso: string): string {
  return clockTime(iso, deviceCalendar);
}
