import { clockTime, dayLabel } from '@repo/core';
import { deviceCalendar } from '@/lib/dates/device-calendar';

export function dayAndTime(iso: string, now: Date = new Date()): string {
  const date = new Date(iso);
  return `${dayLabel(deviceCalendar.dayKey(date), deviceCalendar.dayKey(now))}, ${clockTime(date, deviceCalendar)}`;
}
