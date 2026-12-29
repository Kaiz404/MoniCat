import {
  capturePairingSchema,
  transactionAlertSchema,
  type CapturePairing,
  type TransactionAlert,
} from '@repo/types';

export function parseMetadata(metadata: unknown): Record<string, unknown> {
  let value = metadata;
  if (typeof value === 'string') {
    try {
      value = JSON.parse(value);
    } catch {
      return {};
    }
  }
  return value && typeof value === 'object' ? (value as Record<string, unknown>) : {};
}

export function transactionAlert(metadata: unknown): TransactionAlert | null {
  const { alert } = parseMetadata(metadata);
  return alert ? (transactionAlertSchema.safeParse(alert).data ?? null) : null;
}

export function transactionPairing(metadata: unknown): CapturePairing | null {
  const { pairing } = parseMetadata(metadata);
  return pairing ? (capturePairingSchema.safeParse(pairing).data ?? null) : null;
}
