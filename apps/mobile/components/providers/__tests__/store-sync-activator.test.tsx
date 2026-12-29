import { act, render } from '@testing-library/react-native';
import type { Observable } from '@legendapp/state';

import { financeProjection$ } from '@/lib/finance/projection';
import { refreshLinkedPackagesFromStore } from '@/lib/notifications/linked-packages-cache';
import { StoreSyncActivator } from '../store-sync-activator';

jest.mock('@/lib/auth/auth-context', () => ({ useAuth: () => ({ user: { id: 'user-1' } }) }));
jest.mock('expo-network', () => ({ addNetworkStateListener: () => ({ remove: () => {} }) }));
jest.mock('@repo/data', () => ({ repairDebtMirrors: async () => {} }));
jest.mock('@/lib/finance/integrity', () => ({ repairDebtCurrencies: () => {} }));
jest.mock('@/lib/notifications/installed-apps', () => ({ fillLinkedAppIcons: async () => {} }));
jest.mock('@/lib/wallets/default-wallet', () => ({ syncDefaultWalletFromProfile: async () => {} }));
jest.mock('@/lib/notifications/linked-packages-cache', () => ({
  refreshLinkedPackagesFromStore: jest.fn(() => {
    jest.requireMock('@/lib/store').wallets$.get();
  }),
}));
// A phone with no signal, unless a test says otherwise: sync has started and never gets its answer.
const mockStartStoreSync = jest.fn((): Promise<void> => new Promise(() => {}));
jest.mock('@/lib/auth/device-account', () => ({ startStoreSync: () => mockStartStoreSync() }));
let mockHeldBy = 'user-1';
jest.mock('@/lib/store', () => {
  const { observable } = jest.requireActual('@legendapp/state');
  const names = ['wallets$', 'transactions$', 'categories$', 'categoryPrefs$', 'categoryBudgets$', 'debts$', 'debtActivities$', 'proposedTransactions$', 'splits$'];
  const tables = Object.fromEntries(names.map((name) => [name, observable({})]));
  return { ...tables, store: { all: Object.values(tables), whenPulled: () => new Promise(() => {}), wake: () => {}, holdsRowsOf: (userId: string) => userId === mockHeldBy } };
});

const { wallets$ } = jest.requireMock('@/lib/store') as { wallets$: Observable<Record<string, Record<string, unknown>>> };
const wallet = (id: string) => ({ id, user_id: 'user-1', name: 'Cash', type: 'cash', currency: 'MYR', initial_balance: '5.00', is_active: true });

it('shows the rows this phone holds before sync has answered, and clears them when the session ends', async () => {
  wallets$.set({ cash: wallet('cash') });
  const screen = await render(<StoreSyncActivator />);
  expect(financeProjection$.walletsById.cash.peek()?.initialBalanceMinor).toBe(500);

  await screen.unmount();
  expect(financeProjection$.walletsById.peek()).toEqual({});
});

it("shows nothing of another account's rows, only this one's once they are cleared", async () => {
  mockHeldBy = 'user-2';
  let cleared = () => {};
  mockStartStoreSync.mockReturnValueOnce(new Promise((resolve) => (cleared = resolve)));
  wallets$.set({ theirs: wallet('theirs') });
  await render(<StoreSyncActivator />);
  expect(financeProjection$.walletsById.peek()).toEqual({});

  wallets$.set({ mine: wallet('mine') });
  await act(async () => cleared());
  expect(Object.keys(financeProjection$.walletsById.peek())).toEqual(['mine']);
  mockHeldBy = 'user-1';
});

it('reads the linked apps once at launch, then once for each wallet change', async () => {
  jest.mocked(refreshLinkedPackagesFromStore).mockClear();
  await render(<StoreSyncActivator />);
  expect(refreshLinkedPackagesFromStore).toHaveBeenCalledTimes(1);
  await act(() => wallets$.bank.set(wallet('bank')));
  expect(refreshLinkedPackagesFromStore).toHaveBeenCalledTimes(2);
});
