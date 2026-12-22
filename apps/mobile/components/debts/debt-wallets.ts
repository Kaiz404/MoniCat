import { useValue } from '@legendapp/state/react';
import { useMemo } from 'react';

import { useAuth } from '@/lib/auth/auth-context';
import type { FinanceWallet } from '@repo/core';
import { walletsForUser$ } from '@/lib/finance/selectors';
import { openSheet } from '@/lib/sheet/sheet-store';

/** A debt's money moves only through wallets in its own currency. */
export function useDebtWallets(currency: string): { wallets: FinanceWallet[] } {
  const { user } = useAuth();
  const all = useValue(walletsForUser$(user?.id ?? null));
  const wallets = useMemo(
    () => all.filter((wallet) => wallet.currency === currency),
    [all, currency],
  );
  return { wallets };
}

/** `NO_WALLET` when no money moved; null before one is chosen. */
export const NO_WALLET = 'none';
export type DebtWalletChoice = string | null;

export async function pickDebtWallet(
  title: string,
  wallets: FinanceWallet[],
  choice: DebtWalletChoice,
  noneLabel: string,
): Promise<DebtWalletChoice> {
  const picked = await openSheet({
    kind: 'wallet',
    title,
    wallets,
    selectedId: choice === NO_WALLET ? null : (choice ?? undefined),
    noneLabel,
    noneIcon: 'note-text-outline',
  });
  if (!picked) return null;
  return picked.walletId ?? NO_WALLET;
}
