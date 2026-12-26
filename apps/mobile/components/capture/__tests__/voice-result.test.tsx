import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { financeWallet } from '@/lib/wallets/__tests__/balance-fixture';
import type { CaptureDraft } from '@/lib/capture/capture-stage';
import { financeProjection$ } from '@/lib/finance/projection';
import { getOpenSheet } from '@/lib/sheet/sheet-store';
import { emptyProjection } from '@repo/core';

import { CaptureResult } from '../capture-result-card';

jest.mock('@/lib/auth/auth-context', () => ({
  useAuth: () => ({ user: { id: 'kai' } }),
}));
jest.mock('@/lib/supabase/profile', () => ({
  ensureFinanceTimezone: () => Promise.resolve('Asia/Kuala_Lumpur'),
}));
jest.mock('@/lib/store', () => {
  const { observable } = jest.requireActual('@legendapp/state');
  return {
    wallets$: observable({}),
    transactions$: observable({}),
    categories$: observable({}),
    categoryPrefs$: observable({}),
    categoryBudgets$: observable({}),
    debts$: observable({}),
    debtActivities$: observable({}),
    splits$: observable({}),
    proposedTransactions$: observable({}),
    autoAddRules$: observable({}),
    merchantAliases$: observable({}),
    placeMemories$: observable({}),
    profilePreferences$: observable({ currency: 'MYR' }),
    recurringOverrides$: observable({}),
  };
});
jest.mock('expo-router', () => ({
  router: { dismissTo: jest.fn(), back: jest.fn() },
}));
jest.mock('uniwind', () => ({
  useCSSVariable: (names: string[]) => names.map(() => undefined),
  useUniwind: () => ({ theme: 'light' }),
  withUniwind: <T,>(component: T) => component,
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

const draft: CaptureDraft = {
  kind: 'income',
  merchant: '',
  amountMinor: 4800 as CaptureDraft['amountMinor'],
  categoryId: null,
  walletId: 'cash',
  toWalletId: null,
  transactionDate: new Date(2026, 9, 14, 14, 4).toISOString(),
  evidence: '',
  itemCount: null,
  receipt: null,
  place: { kind: 'auto' },
};

async function heard(over: Partial<CaptureDraft>) {
  const onEdit = jest.fn();
  await render(
    <CaptureResult
      quote={{ source: 'voice', text: "I've added 48 ringgit in cash" }}
      draft={{ ...draft, ...over }}
      here={{ status: 'none' }}
      onEdit={onEdit}
      again={{ label: 'Say again', icon: 'refresh', onPress: jest.fn() }}
      onApprove={jest.fn()}
      approving={false}
    />,
  );
  return onEdit;
}

const canApprove = () => !screen.getByTestId('capture.approve').props.accessibilityState?.disabled;

describe('the check page after Say it', () => {
  beforeEach(() =>
    financeProjection$.set({
      ...emptyProjection(),
      walletsById: {
        cash: financeWallet({ id: 'cash', userId: 'kai', name: 'Cash', type: 'cash' }),
        tng: financeWallet({ id: 'tng', userId: 'kai', name: 'TNG' }),
      },
    }),
  );

  it('changes money in to a transfer from the Type field, dropping what no longer fits', async () => {
    const onEdit = await heard({ categoryId: 'salary' });

    await fireEvent.press(screen.getByTestId('capture.result.type'));
    const sheet = getOpenSheet();
    if (sheet?.kind !== 'transactionType') throw new Error('Type opens the Type sheet');
    expect(sheet.request.selected).toBe('income');
    await act(async () => sheet.settle('transfer'));

    expect(onEdit).toHaveBeenCalledWith({ kind: 'transfer', categoryId: null, toWalletId: null });
  });

  it('a transfer asks for both wallets and no category or place, and needs both to approve', async () => {
    await heard({ kind: 'transfer', walletId: 'cash', toWalletId: null });

    expect(screen.getByTestId('capture.result.wallet')).toBeTruthy();
    expect(screen.queryByTestId('capture.result.category')).toBeNull();
    expect(canApprove()).toBe(false);
  });

  it('a transfer with both wallets can be approved', async () => {
    await heard({ kind: 'transfer', walletId: 'cash', toWalletId: 'tng' });

    expect(screen.getByText('TNG')).toBeTruthy();
    expect(canApprove()).toBe(true);
  });
});
