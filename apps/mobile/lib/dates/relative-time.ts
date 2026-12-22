import { plural } from '@repo/core';

const MS_SECOND = 1_000;
const MS_MINUTE = 60_000;

type TimeAgoInput = string | number | Date | null | undefined;

type FormatTimeAgoOptions = {
  now?: number;
  fallback?: string;
  style?: 'short' | 'long';
  includeSeconds?: boolean;
};

function getElapsedMs(value: TimeAgoInput, now = Date.now()): number | null {
  if (value == null || value === '') return null;
  const timestamp = typeof value === 'number' ? value : new Date(value).getTime();
  if (Number.isNaN(timestamp)) return null;
  return Math.max(0, now - timestamp);
}

export function formatTimeAgo(value: TimeAgoInput, options: FormatTimeAgoOptions = {}): string {
  const {
    now = Date.now(),
    fallback = 'Not available',
    style = 'long',
    includeSeconds = false,
  } = options;
  const elapsed = getElapsedMs(value, now);
  if (elapsed == null) return fallback;

  const minutes = Math.floor(elapsed / MS_MINUTE);
  const hours = Math.floor(minutes / 60);
  const days = Math.floor(hours / 24);

  if (style === 'short') {
    if (minutes < 1) {
      if (includeSeconds) {
        const seconds = Math.max(1, Math.round(elapsed / MS_SECOND));
        return `${seconds}s ago`;
      }
      return 'Just now';
    }
    if (minutes < 60) return `${minutes}m ago`;
    if (hours < 24) return `${hours}h ago`;
    return `${days}d ago`;
  }

  if (minutes < 1) return 'just now';
  if (minutes < 60) {
    return `${plural(minutes, 'minute')} ago`;
  }
  if (hours < 24) {
    return `${plural(hours, 'hour')} ago`;
  }
  return `${plural(days, 'day')} ago`;
}
