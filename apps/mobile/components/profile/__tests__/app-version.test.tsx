import { act, fireEvent, render, screen } from '@testing-library/react-native';
import * as Updates from 'expo-updates';

import { AppVersion } from '@/components/profile/app-version';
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

it('says the version and when its code was made', async () => {
  await render(<AppVersion />);
  expect(screen.getByText('Version 1.0.0 from 23 Dec 2025, 9:31 am')).toBeTruthy();
});

it('downloads a new update, then restarts only when asked', async () => {
  check.mockResolvedValue({ isAvailable: true, isRollBackToEmbedded: false });
  fetchUpdate.mockResolvedValue({ isNew: true, isRollBackToEmbedded: false });
  await render(<AppVersion />);

  await press('Check for updates');
  expect(Updates.reloadAsync).not.toHaveBeenCalled();

  await press('Restart to update');
  expect(Updates.reloadAsync).toHaveBeenCalledTimes(1);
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
