import { extractDateContext, planReceiptDetails, receiptFromResult } from '@repo/core';
import * as ImagePicker from 'expo-image-picker';
import { useSyncExternalStore } from 'react';

import { getAiClient } from '@/lib/ai/client';
import { isOffline } from '@/lib/network/offline';
import { scanAndNormalizeReceipt } from '@/lib/receipts/scan-receipt';
import { openSheet } from '@/lib/sheet/sheet-store';
import { commit, ledgerView } from '@/lib/store/writes';

export type ReceiptWay = 'camera' | 'photos';

export async function chooseReceiptWay(): Promise<ReceiptWay | null> {
  const way = await openSheet({
    kind: 'ways',
    title: 'Add a receipt',
    ways: [
      { id: 'camera', label: 'Take a photo', icon: 'camera-outline' },
      { id: 'photos', label: 'Choose from your photos', icon: 'image-outline' },
    ],
  });
  return way === 'camera' || way === 'photos' ? way : null;
}

export async function pickReceiptImage(way: ReceiptWay): Promise<string | null> {
  if (way === 'camera') return scanAndNormalizeReceipt();
  const picked = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.8 });
  return picked.canceled ? null : (picked.assets[0]?.uri ?? null);
}

export type ReceiptReading = 'reading' | 'unreadable' | 'offline';

const readings = new Map<string, ReceiptReading>();
const listeners = new Set<() => void>();

function setReading(transactionId: string, state: ReceiptReading | null) {
  if (state) readings.set(transactionId, state);
  else readings.delete(transactionId);
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useReceiptReading(transactionId: string): ReceiptReading | null {
  return useSyncExternalStore(subscribe, () => readings.get(transactionId) ?? null);
}

export type ReadOutcome = 'read' | 'unreadable' | 'offline' | 'unavailable';

/** Keeps only the receipt's lines; amount, merchant, date and category stay as the bank alert or typed entry said. */
export async function readReceiptFor(transactionId: string, imageUri: string): Promise<ReadOutcome> {
  setReading(transactionId, 'reading');
  try {
    const result = await getAiClient().extractFromImage({
      imageUri,
      wallets: [],
      ...extractDateContext(new Date()),
    });
    const details = receiptFromResult(result);
    if (details) {
      commit(planReceiptDetails(transactionId, details, ledgerView(), { now: new Date().toISOString() }));
      setReading(transactionId, null);
      return 'read';
    }
    if (result.status === 'unavailable') {
      const offline = await isOffline();
      setReading(transactionId, offline ? 'offline' : null);
      return offline ? 'offline' : 'unavailable';
    }
    setReading(transactionId, 'unreadable');
    return 'unreadable';
  } catch {
    setReading(transactionId, 'unreadable');
    return 'unreadable';
  }
}
