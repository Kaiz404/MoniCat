import { clockTime, dayLabel, formatSignedMoney, type Calendar, type TransactionRow } from '@repo/core';
import type { ProposedTransaction } from '@repo/types';

export function rowDay(at: string, now: Date, calendar: Calendar): string {
  return dayLabel(calendar.dayKey(at), calendar.dayKey(now));
}

export function rowWhen(at: string, now: Date, calendar: Calendar): string {
  return calendar.dayKey(at) === calendar.dayKey(now) ? clockTime(at, calendar) : rowDay(at, now, calendar);
}

type AmountTone = 'expense' | 'income' | 'transfer';

export function rowAmount(row: Pick<TransactionRow, 'kind' | 'amountMinor' | 'currency'>): { text: string; tone: AmountTone } {
  return { text: formatSignedMoney(row.kind, row.amountMinor, row.currency), tone: row.kind };
}

export function captureSource(proposal: Pick<ProposedTransaction, 'sourceType' | 'notificationTitle'>): string {
  switch (proposal.sourceType) {
    case 'text':
      return 'Moni chat';
    case 'image':
      return 'Receipt';
    case 'notification':
      return proposal.notificationTitle ? `${proposal.notificationTitle} alert` : 'Bank alert';
  }
}

export const SOURCE_LABELS = {
  manual: 'Manual',
  voice: 'Voice',
  moni: 'Moni',
  notification: 'Notification',
  camera: 'Camera',
} as const;

type SourceKey = keyof typeof SOURCE_LABELS;

export const SOURCE_ICONS: Record<SourceKey, string> = {
  manual: 'pencil-outline',
  voice: 'microphone',
  moni: 'message-text-outline',
  notification: 'bell-outline',
  camera: 'camera-outline',
};

export function sourceOf(metadata: Record<string, unknown>): SourceKey {
  const source = metadata.source;
  return typeof source === 'string' && source in SOURCE_LABELS ? (source as SourceKey) : 'manual';
}

