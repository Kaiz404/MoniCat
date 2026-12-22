import { createCalendar } from '@repo/core';

import { profilePreferences$ } from '@/lib/store';

export function financeTimezone(): string {
  return (
    profilePreferences$.peek()?.finance_timezone ||
    Intl.DateTimeFormat().resolvedOptions().timeZone ||
    'UTC'
  );
}

export function chatDay(at: string | Date, timeZone: string = financeTimezone()): string {
  return createCalendar(timeZone).dayKey(at);
}

export function todayChatDay(now: Date = new Date()): string {
  return chatDay(now);
}
