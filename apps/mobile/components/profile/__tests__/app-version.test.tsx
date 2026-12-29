import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Clipboard } from 'react-native';
import * as Updates from 'expo-updates';

import { AppVersion } from '@/components/profile/app-version';
import { legendPersistPlugin } from '@/lib/mmkv/legend-store';
import { showToast } from '@/lib/toast/toast-store';

let mockPending = false;

jest.mock('uniwind', () => ({
  useCSSVariable: (names: string[]) => names.map(() => undefined),
  useUniwind: () => ({ theme: 'light' }),
}));
jest.mock('expo-constants', () => ({
  __esModule: true,
  default: { expoConfig: { version: '1.0.0' } },
}));
jest.mock('expo-updates', () => ({
  updateId: 'update-1',
  runtimeVersion: 'runtime-1',
  channel: 'preview',
  isEnabled: true,
  createdAt: new Date('2025-12-23T01:31:00Z'),
  useUpdates: () => ({ isUpdatePending: mockPending }),
  checkForUpdateAsync: jest.fn(),
  fetchUpdateAsync: jest.fn(),
  reloadAsync: jest.fn(async () => {}),
}));
jest.mock('@/lib/toast/toast-store', () => ({ showToast: jest.fn() }));

const check = Updates.checkForUpdateAsync as jest.Mock;
const fetchUpdate = Updates.fetchUpdateAsync as jest.Mock;
const press = (name: string) =>
  act(async () => await fireEvent.press(screen.getByRole('button', { name })));

beforeEach(() => {
  mockPending = false;
  jest.clearAllMocks();
});

it.each([
  ['2025-12-23T01:31:20Z', 'just now'],
  ['2025-12-23T01:36:00Z', '5 minutes ago'],
  ['2025-12-23T04:31:00Z', '3 hours ago'],
  ['2025-12-24T02:00:00Z', '1 day ago'],
  ['2025-12-26T01:31:00Z', '3 days ago'],
  ['2026-01-07T01:31:00Z', '2 weeks ago'],
  ['2026-03-23T01:31:00Z', '3 months ago'],
])('at %s says its code is from %s', async (now, age) => {
  jest.useFakeTimers({ now: new Date(now), doNotFake: ['setImmediate', 'queueMicrotask', 'nextTick'] });
  try {
    await render(<AppVersion />);
    expect(screen.getByText(`Version 1.0.0 from ${age}`)).toBeTruthy();
  } finally {
    jest.useRealTimers();
  }
});

it('copies what tells one install from another', async () => {
  const setString = jest.spyOn(Clipboard, 'setString').mockImplementation(() => {});
  await render(<AppVersion />);

  await act(async () => await fireEvent.press(screen.getByTestId('profile.version')));

  expect(setString.mock.calls[0]?.[0].split('\n')).toEqual([
    'Version 1.0.0',
    'Commit unknown',
    'Update update-1',
    'Runtime runtime-1',
    'Channel preview',
    'Made 2025-12-23T01:31:00.000Z',
  ]);
  expect(showToast).toHaveBeenCalledWith({ text: 'Version copied' });
});

it('downloads a new update, then restarts only when asked', async () => {
  check.mockResolvedValue({ isAvailable: true, isRollBackToEmbedded: false });
  fetchUpdate.mockResolvedValue({ isNew: true, isRollBackToEmbedded: false });
  await render(<AppVersion />);

  await press('Check for updates');
  expect(Updates.reloadAsync).not.toHaveBeenCalled();

  const savedWhole = jest.spyOn(legendPersistPlugin, 'writeSnapshots');
  await press('Restart to update');
  expect(Updates.reloadAsync).toHaveBeenCalledTimes(1);
  // The update may be a rollback to JS that reads only the snapshots.
  expect(savedWhole.mock.invocationCallOrder[0]).toBeLessThan(jest.mocked(Updates.reloadAsync).mock.invocationCallOrder[0]!);
});

it('takes a rollback like an update', async () => {
  check.mockResolvedValue({ isAvailable: false, isRollBackToEmbedded: true });
  fetchUpdate.mockResolvedValue({ isNew: false, isRollBackToEmbedded: true });
  await render(<AppVersion />);

  await press('Check for updates');

  expect(screen.getByRole('button', { name: 'Restart to update' })).toBeTruthy();
});

it('offers the restart at once when the launch already downloaded an update', async () => {
  mockPending = true;
  await render(<AppVersion />);

  await press('Restart to update');

  expect(check).not.toHaveBeenCalled();
  expect(Updates.reloadAsync).toHaveBeenCalledTimes(1);
});

it('says when there is nothing new, and downloads nothing', async () => {
  check.mockResolvedValue({ isAvailable: false, isRollBackToEmbedded: false });
  await render(<AppVersion />);

  await press('Check for updates');

  expect(fetchUpdate).not.toHaveBeenCalled();
  expect(showToast).toHaveBeenCalledWith({ text: 'No new update for this version' });
});

it('says a failed check failed and can be tried again', async () => {
  check.mockRejectedValue(new Error('offline'));
  await render(<AppVersion />);

  await press('Check for updates');

  expect(showToast).toHaveBeenCalledWith({
    text: "Couldn't check for updates. Try again.",
    tone: 'removed',
  });
  expect(screen.getByRole('button', { name: 'Check for updates' })).toBeTruthy();
});
