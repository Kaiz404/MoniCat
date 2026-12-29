import { plural } from '@repo/core';

const MS_MINUTE = 60_000;

export function formatTimeAgo(at: string | Date, { now }: { now: number }): string {
  const minutes = Math.floor(Math.max(0, now - new Date(at).getTime()) / MS_MINUTE);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${plural(minutes, 'minute')} ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${plural(hours, 'hour')} ago`;
  return `${plural(Math.floor(hours / 24), 'day')} ago`;
}
