import type { ProposedTransaction } from '@repo/types';

import { getCachedInstalledAppsMap } from '@/lib/notifications/installed-apps';
import { linkedAppLabel } from '@/lib/notifications/linked-packages-cache';
import { clockTime, dayLabel } from '@repo/core';
import { deviceCalendar } from '@/lib/dates/device-calendar';

type Source = Pick<
  ProposedTransaction,
  'sourceType' | 'sourceApp' | 'notificationTitle'
>;

export function captureBankName(proposal: Source): string {
  const { sourceApp } = proposal;
  const app = sourceApp
    ? (getCachedInstalledAppsMap()?.get(sourceApp)?.label ?? linkedAppLabel(sourceApp))
    : null;
  return app ?? proposal.notificationTitle ?? 'Bank';
}

export function captureSourceLabel(proposal: Source): string {
  switch (proposal.sourceType) {
    case 'notification':
      return `${captureBankName(proposal)} alert`;
    case 'text':
      return 'Moni chat';
    case 'image':
      return 'Receipt';
  }
}

export function captureTime(value: string, now: Date = new Date()): string {
  const date = new Date(value);
  const time = clockTime(date, deviceCalendar);
  const day = dayLabel(deviceCalendar.dayKey(date), deviceCalendar.dayKey(now));
  return day === 'Today' ? time : `${day} at ${time}`;
}
