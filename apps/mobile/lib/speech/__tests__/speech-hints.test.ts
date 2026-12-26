import type { ExpoSpeechRecognitionResultEvent } from 'expo-speech-recognition';

import { buildSpeechRecognitionOptions, getTranscriptFromResult } from '../speech-recognition';

jest.mock('expo-speech-recognition', () => ({
  ExpoSpeechRecognitionModule: { supportsOnDeviceRecognition: () => false },
}));
jest.mock('@/lib/permissions/ask-for-permission', () => ({ askForPermission: jest.fn() }));
jest.mock('@/lib/store', () => {
  const rows = (count: number, row: object) =>
    Object.fromEntries(Array.from({ length: count }, (_, index) => [`${JSON.stringify(row)}${index}`, row]));
  return {
    wallets$: { peek: () => ({ a: { name: 'TNG eWallet', currency: 'MYR' }, b: { name: 'Old bank', currency: 'USD', deleted: true } }) },
    categories$: { peek: () => rows(200, { name: 'Food' }) },
    transactions$: { peek: () => ({ ...rows(1, { merchant: 'Village Grocer' }), ...rows(3, { merchant: 'Tealive' }) }) },
  };
});

const heard = (isFinal: boolean, ...hearings: string[]) =>
  ({ isFinal, results: hearings.map((transcript) => ({ transcript, confidence: 0.5, segments: [] })) }) as ExpoSpeechRecognitionResultEvent;

describe('the words the recogniser listens for', () => {
  it("leads with the user's wallets, their currency and the shops they go to most", () => {
    const { contextualStrings } = buildSpeechRecognitionOptions();
    expect(contextualStrings?.slice(0, 5)).toEqual(['TNG eWallet', 'ringgit', 'RM', 'Tealive', 'Village Grocer']);
    expect(contextualStrings).toEqual(expect.arrayContaining(['topped up', 'Food']));
    expect(contextualStrings).not.toContain('Old bank');
    expect(contextualStrings!.length).toBeLessThanOrEqual(100);
  });
});

describe('which hearing Moni takes', () => {
  it('takes the one that names money when the likeliest does not', () => {
    expect(getTranscriptFromResult(heard(true, 'added forty eight ring it', 'added 48 ringgit'))).toBe('added 48 ringgit');
  });

  it('keeps the likeliest when it names money, or none does', () => {
    expect(getTranscriptFromResult(heard(true, 'lunch 12 ringgit', 'lunch 20 ringgit'))).toBe('lunch 12 ringgit');
    expect(getTranscriptFromResult(heard(true, 'coffee nine', 'coffee mine'))).toBe('coffee nine');
  });

  it('never swaps words while they are still being heard', () => {
    expect(getTranscriptFromResult(heard(false, 'added 48 ring', 'added 48 ringgit'))).toBe('added 48 ring');
  });
});
