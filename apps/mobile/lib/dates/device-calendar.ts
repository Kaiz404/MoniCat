import { createCalendar } from '@repo/core';

export const deviceCalendar = createCalendar(
  Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
);
