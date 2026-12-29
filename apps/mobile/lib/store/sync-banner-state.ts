import type { NetworkState } from 'expo-network';

type SyncBannerState =
  | { kind: 'offline' }
  | { kind: 'syncError'; pending: number }
  | null;

/**
 * Offline wins over a sync error, since without a network every sync fails. An unknown network
 * counts as online so the banner never flashes.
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
  return { kind: 'syncError', pending };
}
