import type { NetworkState } from 'expo-network';

export type SyncBannerState =
  | { kind: 'offline' }
  | { kind: 'syncError'; pending: number; retry: boolean }
  | null;

/**
 * Offline wins over a sync error, since without a network every sync fails. An unknown network
 * counts as online so the banner never flashes. A write Supabase refused retries only on next open.
 */
export function syncBannerState(
  network: Pick<NetworkState, 'isConnected' | 'isInternetReachable'>,
  sync: { failedPull: boolean; waiting: number; refused: number },
): SyncBannerState {
  if (network.isConnected === false || network.isInternetReachable === false) {
    return { kind: 'offline' };
  }
  const pending = sync.waiting + sync.refused;
  if (!sync.failedPull && pending === 0) return null;
  return { kind: 'syncError', pending, retry: sync.failedPull || sync.waiting > 0 };
}
