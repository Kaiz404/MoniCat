import { createCalendar } from '@repo/core';

import { deviceZone } from '@/lib/dates/device-calendar';
import { profilePreferences$ } from '@/lib/store';

export function financeTimezone(): string {
  return profilePreferences$.peek()?.finance_timezone || deviceZone();
}

export function chatDay(at: string | Date, timeZone: string = financeTimezone()): string {
  return createCalendar(timeZone).dayKey(at);
}

export function todayChatDay(now: Date = new Date()): string {
  return chatDay(now);
}
