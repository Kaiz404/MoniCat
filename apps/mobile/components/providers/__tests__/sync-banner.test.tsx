import { observable } from '@legendapp/state';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { SyncBanner } from '../sync-banner';

const mockStore = {
  writes$: observable({ waiting: 0, refused: 0 }),
  refusedPulls$: observable<Record<string, boolean>>({}),
  retryNow: jest.fn(),
};
jest.mock('@/lib/store', () => ({
  get store() {
    return mockStore;
  },
  transactions$: {},
}));
const mockShowToast = jest.fn();
jest.mock('@/lib/toast/toast-store', () => ({ showToast: (toast: unknown) => mockShowToast(toast) }));
jest.mock('@/hooks/use-theme-tokens', () => ({
  useThemeTokens: () => ({ states: { attention: '#000' }, foreground: '#000' }),
}));
jest.mock('@/components/ui/icon-symbol', () => ({ IconSymbol: () => null }));
jest.mock('expo-network', () => ({
  useNetworkState: () => ({
    isConnected: true,
    isInternetReachable: true,
  }),
}));

describe('the sync banner', () => {
  it('says it couldn’t sync when the wallets pull was refused on a phone with saved rows', async () => {
    mockStore.refusedPulls$.set({
      transactions: false,
      wallets: true,
    });
    await render(<SyncBanner screen="home" />);
    expect(screen.getByText(/Couldn't sync\./)).toBeTruthy();
    expect(screen.getByText('Retry')).toBeTruthy();
  });

  it('stays away when every pull landed', async () => {
    mockStore.refusedPulls$.set({
      transactions: false,
      wallets: false,
    });
    await render(<SyncBanner screen="home" />);
    expect(screen.queryByText(/Couldn't sync/)).toBeNull();
  });

  it.each([
    [true, 'Synced'],
    [false, "Still couldn't sync. Try again later."],
  ])('is busy while Retry runs, then says how it went (synced: %s)', async (synced, text) => {
    mockShowToast.mockClear();
    mockStore.refusedPulls$.set({});
    mockStore.writes$.set({ waiting: 2, refused: 2 });
    let answer = (_synced: boolean) => {};
    mockStore.retryNow.mockReturnValue(new Promise<boolean>((resolve) => (answer = resolve)));
    await render(<SyncBanner screen="home" />);
    const retry = () => screen.getByRole('button', { name: 'Retry' });

    await fireEvent.press(retry());
    expect(retry()).toBeBusy();
    expect(mockShowToast).not.toHaveBeenCalled();

    await act(async () => answer(synced));
    expect(retry()).not.toBeBusy();
    expect(mockShowToast).toHaveBeenCalledWith(expect.objectContaining({ text }));
  });
});
