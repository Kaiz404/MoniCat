import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';

import { approve, chartStep, glidePickUp, keypadTap, notMine, scrubStep, toggleOn } from '@/lib/haptics';

jest.mock('expo-haptics', () => ({
  ...jest.requireActual('expo-haptics'),
  performAndroidHapticsAsync: jest.fn(() => Promise.resolve()),
  notificationAsync: jest.fn(() => Promise.resolve()),
  impactAsync: jest.fn(() => Promise.resolve()),
  selectionAsync: jest.fn(() => Promise.resolve()),
}));

const haptics = jest.mocked(Haptics);

function onPlatform(os: 'android' | 'ios', version = 36) {
  jest.replaceProperty(Platform, 'OS', os);
  jest.spyOn(Platform, 'Version', 'get').mockReturnValue(version);
}

beforeEach(() => jest.clearAllMocks());
afterEach(() => jest.restoreAllMocks());

describe('haptics on Android', () => {
  beforeEach(() => onPlatform('android'));

  it('approve plays Confirm and notMine plays Reject', () => {
    approve();
    notMine();

    expect(haptics.performAndroidHapticsAsync.mock.calls).toEqual([['confirm'], ['reject']]);
    expect(haptics.notificationAsync).not.toHaveBeenCalled();
  });

  it('a keypad digit plays Keyboard_Tap', () => {
    keypadTap();

    expect(haptics.performAndroidHapticsAsync.mock.calls).toEqual([['keyboard-tap']]);
  });
});

describe('chartStep', () => {
  it('plays Segment_Tick on Android, or Segment_Frequent_Tick where points are dense', () => {
    onPlatform('android');
    chartStep(false);
    chartStep(true);
    expect(haptics.performAndroidHapticsAsync.mock.calls).toEqual([
      ['segment-tick'],
      ['segment-frequent-tick'],
    ]);
  });

  it('plays a selection on iOS however dense the points are', () => {
    onPlatform('ios');
    chartStep(false);
    chartStep(true);
    expect(haptics.selectionAsync).toHaveBeenCalledTimes(2);
  });
});

describe('haptics on iOS', () => {
  beforeEach(() => onPlatform('ios'));

  it('approve plays a success notification and a keypad digit plays nothing', () => {
    approve();
    keypadTap();
    scrubStep();

    expect(haptics.notificationAsync.mock.calls).toEqual([['success']]);
    expect(haptics.selectionAsync).toHaveBeenCalledTimes(1);
    expect(haptics.performAndroidHapticsAsync).not.toHaveBeenCalled();
  });
});


describe('on an Android older than a haptic type', () => {
  it('Android 11 plays the nearest older tick, click and press for the Android 14 types', () => {
    onPlatform('android', 30);
    scrubStep();
    chartStep(true);
    toggleOn();
    glidePickUp();
    approve();

    expect(haptics.performAndroidHapticsAsync.mock.calls).toEqual([
      ['clock-tick'],
      ['text-handle-move'],
      ['context-click'],
      ['long-press'],
      ['confirm'],
    ]);
  });

  it('Android 8 walks down to types every phone has, and keeps approve and not mine apart', () => {
    onPlatform('android', 26);
    chartStep(true);
    approve();
    notMine();

    expect(haptics.performAndroidHapticsAsync.mock.calls).toEqual([
      ['clock-tick'],
      ['long-press'],
      ['virtual-key'],
    ]);
  });

  it('a haptic the phone refuses anyway does not surface as an unhandled rejection', async () => {
    onPlatform('android', 30);
    haptics.performAndroidHapticsAsync.mockRejectedValueOnce(new Error('no activity'));
    const unhandled = jest.fn();
    process.on('unhandledRejection', unhandled);

    keypadTap();
    await new Promise((resolve) => setImmediate(resolve));

    process.off('unhandledRejection', unhandled);
    expect(unhandled).not.toHaveBeenCalled();
  });
});
