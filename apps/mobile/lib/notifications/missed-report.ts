import { curatedPackagesEquivalent } from '@/lib/notifications/notification-package-aliases';

export type MissedTransactionParams = {
  missedFrom: string;
  walletId?: string;
  amount?: string;
  merchant?: string;
  date?: string;
  type?: 'income';
};

export function walletForApp<W extends { id: string; notificationPackage: string | null }>(
  packageName: string,
  wallets: readonly W[],
): W | undefined {
  return wallets.find((wallet) => curatedPackagesEquivalent(wallet.notificationPackage, packageName));
}
