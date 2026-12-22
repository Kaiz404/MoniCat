import { Platform } from 'react-native';
import {
  ExpoSpeechRecognitionModule,
  type ExpoSpeechRecognitionOptions,
  type ExpoSpeechRecognitionResultEvent,
} from 'expo-speech-recognition';

import { askForPermission, type Permission } from '@/lib/permissions/ask-for-permission';
import { categories$, wallets$ } from '@/lib/store';

const TAG = '[Moni/Speech]';

export const SPEECH_LOCALE = 'en-US';

const STATIC_CONTEXTUAL_STRINGS = [
  'transfer',
  'expense',
  'income',
  'receipt',
  'refund',
  'budget',
  'Starbucks',
  'Subway',
  'Grab',
  "McDonald's",
  'Walmart',
  'Amazon',
  'dollars',
  'fifty',
  'twenty',
  'hundred',
  'thousand',
  'lunch',
  'dinner',
  'coffee',
  'groceries',
  'gas',
  'rent',
  'USD',
  'SGD',
  'EUR',
  'GBP',
  'MYR',
];

export function getSpeechContextualStrings(): string[] {
  const dynamic: string[] = [];

  const wallets = wallets$.peek() as Record<string, { name?: string; deleted?: boolean }> | null;
  for (const row of Object.values(wallets ?? {})) {
    if (row?.name && !row.deleted) dynamic.push(row.name);
  }

  const categories = categories$.peek() as Record<
    string,
    { name?: string; deleted?: boolean }
  > | null;
  for (const row of Object.values(categories ?? {})) {
    if (row?.name && !row.deleted) dynamic.push(row.name);
  }

  return [...new Set([...STATIC_CONTEXTUAL_STRINGS, ...dynamic])].slice(0, 100);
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

export function getTranscriptFromResult(event: ExpoSpeechRecognitionResultEvent): string {
  return event?.results?.[0]?.transcript?.trim() ?? '';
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
