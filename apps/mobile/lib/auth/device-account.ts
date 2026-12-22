import { pruneCompleted } from '@/lib/ai/processing-queue';
import { syncBillReminders } from '@/lib/notifications/bill-reminder';
import { store } from '@/lib/store';
import { clearDefaultWalletCache } from '@/lib/wallets/default-wallet';

export async function forgetAccountOnDevice(): Promise<void> {
  clearDefaultWalletCache();
  // A capture waiting on the backend must not land in the next account on this phone.
  pruneCompleted();
  await syncBillReminders([]).catch(() => {});
  await import('@/lib/notifications/evening')
    .then(({ syncEveningNotifications }) => syncEveningNotifications([]))
    .catch(() => {});
}

export const startStoreSync = (options?: { fullReset?: boolean }) =>
  store.startSync(options, { beforeClear: forgetAccountOnDevice });
