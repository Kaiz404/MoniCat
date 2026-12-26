import { Platform } from 'react-native';
import {
  ExpoSpeechRecognitionModule,
  type ExpoSpeechRecognitionOptions,
  type ExpoSpeechRecognitionResultEvent,
} from 'expo-speech-recognition';

import { askForPermission, type Permission } from '@/lib/permissions/ask-for-permission';
import { categories$, transactions$, wallets$ } from '@/lib/store';
import { currencyInfo, spokenMoney } from '@repo/core';

const TAG = '[Moni/Speech]';

const SPEECH_LOCALE = 'en-US';

/** Words a money sentence turns on, which a general recogniser mishears without a hint. */
const MONEY_WORDS = [
  'spent', 'paid', 'bought', 'cost', 'received', 'earned', 'got paid', 'refund', 'salary', 'bonus', 'allowance',
  'added', 'deposited', 'withdrew', 'transferred', 'topped up', 'top up', 'reload', 'moved', 'lent', 'borrowed',
  'cash', 'card', 'bank', 'wallet', 'savings', 'bill', 'rent', 'subscription', 'instalment', 'groceries',
  'petrol', 'parking', 'toll', 'breakfast', 'lunch', 'dinner', 'coffee', 'hundred', 'thousand', 'point', 'cents',
];
const MAX_HINTS = 100;
const MAX_SHOPS = 30;

type Named = { name?: string | null; deleted?: boolean | null };

function rowsOf<T>(table: unknown): T[] {
  return Object.values((table ?? {}) as Record<string, T | null>).filter((row) => row !== null);
}

function usualShops(): string[] {
  const visits = new Map<string, number>();
  for (const row of rowsOf<{ merchant?: string | null; deleted?: boolean | null }>(transactions$.peek())) {
    if (row.merchant && !row.deleted) visits.set(row.merchant, (visits.get(row.merchant) ?? 0) + 1);
  }
  return [...visits].sort((a, b) => b[1] - a[1]).slice(0, MAX_SHOPS).map(([shop]) => shop);
}

/** The user's own names come first: the list is capped, and those are what a recogniser can't know. */
function getSpeechContextualStrings(): string[] {
  const wallets = rowsOf<Named & { currency?: string }>(wallets$.peek()).filter((row) => !row.deleted);
  const categories = rowsOf<Named>(categories$.peek()).filter((row) => !row.deleted);
  const currencies = wallets.flatMap(({ currency }) => {
    if (!currency) return [];
    const { plural, symbol } = currencyInfo(currency);
    return [plural, symbol];
  });
  const hints = [
    ...wallets.map((row) => row.name),
    ...currencies,
    ...usualShops(),
    ...MONEY_WORDS,
    ...categories.map((row) => row.name),
  ].filter((hint): hint is string => !!hint);
  return [...new Set(hints)].slice(0, MAX_HINTS);
}

/** Android reports about -2 to 10; talking at the phone sits near 8. */
const LOUD = 8;

export function micLevel(value: number): number {
  return Math.min(1, Math.max(0, value / LOUD));
}

/** Until a check says `installed`, listen through the platform service so a missing model never holds the mic back. */
let onDeviceModel: 'unknown' | 'installed' | 'missing' = 'unknown';
let checking: Promise<void> | null = null;

function usesOnDeviceModel(): boolean {
  if (!ExpoSpeechRecognitionModule.supportsOnDeviceRecognition()) return false;
  return Platform.OS !== 'android' || onDeviceModel === 'installed';
}

export function buildSpeechRecognitionOptions(
  overrides?: Partial<ExpoSpeechRecognitionOptions>,
): ExpoSpeechRecognitionOptions {
  const onDevice = usesOnDeviceModel();

  return {
    lang: SPEECH_LOCALE,
    interimResults: true,
    continuous: true,
    maxAlternatives: 5,
    requiresOnDeviceRecognition: onDevice,
    addsPunctuation: onDevice,
    contextualStrings: getSpeechContextualStrings(),
    volumeChangeEventOptions: { enabled: true, intervalMillis: 100 },
    ...overrides,
  };
}

export const MICROPHONE: Permission = {
  kind: 'microphone',
  read: () => ExpoSpeechRecognitionModule.getPermissionsAsync(),
  request: () => ExpoSpeechRecognitionModule.requestPermissionsAsync(),
};

export async function ensureSpeechPermissions(): Promise<boolean> {
  return (await askForPermission(MICROPHONE)) === 'granted';
}

function downloadOfflineModel(allowDialog: boolean) {
  // API 33 shows a system dialog for it; Android 14 and later download quietly.
  if (typeof Platform.Version === 'number' && Platform.Version < 34 && !allowDialog) return;
  ExpoSpeechRecognitionModule.androidTriggerOfflineModelDownload({ locale: SPEECH_LOCALE })
    .then(({ status }) => {
      if (status === 'download_success') onDeviceModel = 'installed';
    })
    .catch((e: unknown) => console.warn(TAG, 'Offline model download failed:', e));
}

/** Resolves after the check, never the download: Android 14 resolves only once the whole model is on the phone, and the mic must not wait. */
export function prepareOfflineSpeechModel(options?: { allowDialog?: boolean }): Promise<void> {
  if (Platform.OS !== 'android' || onDeviceModel === 'installed') return Promise.resolve();
  if (!ExpoSpeechRecognitionModule.supportsOnDeviceRecognition()) return Promise.resolve();

  checking ??= ExpoSpeechRecognitionModule.getSupportedLocales({})
    .then(({ installedLocales }) => {
      onDeviceModel = installedLocales.includes(SPEECH_LOCALE) ? 'installed' : 'missing';
      if (onDeviceModel === 'missing') downloadOfflineModel(options?.allowDialog === true);
    })
    .catch((e: unknown) => console.warn(TAG, 'Offline model check failed:', e))
    .finally(() => {
      checking = null;
    });
  return checking;
}

export function resetOfflineSpeechModel() {
  onDeviceModel = 'unknown';
  checking = null;
}

/** The likeliest hearing, unless it names no money and another does: "forty eight ringgit" over "forty eight ring it". */
export function getTranscriptFromResult(event: ExpoSpeechRecognitionResultEvent): string {
  const hearings = (event?.results ?? []).map((result) => result.transcript.trim());
  const [likeliest = ''] = hearings;
  if (!event?.isFinal || spokenMoney(likeliest) !== null) return likeliest;
  return hearings.find((hearing) => spokenMoney(hearing) !== null) ?? likeliest;
}

export function mergeTranscriptWithBase(base: string, transcript: string): string {
  const trimmed = transcript.trim();
  if (!trimmed) return base;
  const prefix = base.trim().length ? `${base.trimEnd()} ` : '';
  return prefix + trimmed;
}

function words(text: string): string {
  return text.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, '').replace(/\s+/g, ' ').trim();
}

/** A recognizer can repeat a final segment or resend what is already final; joined blindly it reads "Coffee Coffee five". */
export function joinSpeech(committed: string, text: string): string {
  if (!committed) return text;
  const before = words(committed);
  const next = words(text);
  if (!next || before === next || before.endsWith(` ${next}`)) return committed;
  if (next.startsWith(`${before} `)) return text;
  return `${committed} ${text}`;
}
