import { useEffect, useLayoutEffect } from 'react';
import { AppState } from 'react-native';
import { addNetworkStateListener } from 'expo-network';
import { observe } from '@legendapp/state';
import { repairDebtMirrors } from '@repo/data';
import { useAuth } from '@/lib/auth/auth-context';
import { startStoreSync } from '@/lib/auth/device-account';
import { store } from '@/lib/store';
import { startFinanceProjection } from '@/lib/finance/projection';
import { repairDebtCurrencies } from '@/lib/finance/integrity';
import { fillLinkedAppIcons } from '@/lib/notifications/installed-apps';
import { refreshLinkedPackagesFromStore } from '@/lib/notifications/linked-packages-cache';
import { syncDefaultWalletFromProfile } from '@/lib/wallets/default-wallet';

/** Legend-State remote sync needs the synced table roots observed. */
export function StoreSyncActivator() {
  const { user } = useAuth();
  const userId = user?.id;

  // Before paint, and before sync, which can wait on the network: Home opens on the rows this phone holds, not on zeros.
  useLayoutEffect(() => (userId && store.holdsRowsOf(userId) ? startFinanceProjection() : undefined), [userId]);

  useEffect(() => {
    if (!userId) return;
    let stopProjection: (() => void) | undefined;
    let cancelled = false;
    const heldBefore = store.holdsRowsOf(userId);

    // Observe roots before enabling sync so Legend-State does not skip remote I/O. A listener is enough: an
    // `observe` reads its table again after each change, which walks every cached row once one is added.
    const disposers = store.all.map((table$) => {
      table$.get();
      return table$.onChange(() => {});
    });

    void startStoreSync({ fullReset: true })
      .then(() => {
        // Another account's rows are cleared by now.
        if (!heldBefore && !cancelled) stopProjection = startFinanceProjection();
      })
      .catch(() => {});
    // Store sync resolves before its pulls land, so the repairs wait for this account's rows.
    void store.whenPulled(['wallets', 'debts', 'debt_activities']).then((landed) => {
      if (landed && !cancelled) repairDebtCurrencies();
    });
    void repairDebtMirrors(store).catch(() => {});
    // Runs once now, then on each wallet change.
    const walletsDispose = observe(() => {
      refreshLinkedPackagesFromStore();
    });
    void fillLinkedAppIcons().catch(() => {});
    void syncDefaultWalletFromProfile().catch(() => {});

    const networkBack = addNetworkStateListener(({ isConnected, isInternetReachable }) => {
      if (isConnected && isInternetReachable !== false) store.wake();
    });
    const appBack = AppState.addEventListener('change', (state) => {
      if (state === 'active') store.wake();
    });

    return () => {
      cancelled = true;
      stopProjection?.();
      networkBack.remove();
      appBack.remove();
      walletsDispose();
      for (const dispose of disposers) {
        dispose();
      }
    };
  }, [userId]);

  return null;
}
