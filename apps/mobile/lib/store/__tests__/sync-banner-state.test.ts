import { syncBannerState } from '@/lib/store/sync-banner-state';

const online = { isConnected: true, isInternetReachable: true };
const ok = { failedPull: false, waiting: 0, refused: 0 };
const trying = { failedPull: false, waiting: 2, refused: 0 };

describe('syncBannerState', () => {
  it('shows nothing while online and syncing', () => {
    expect(syncBannerState(online, ok)).toBeNull();
    expect(syncBannerState(online, trying)).toEqual({ kind: 'syncError', pending: 2 });
  });

  it('counts refused writes with the ones still trying, and shows a failed pull with none', () => {
    const state = (sync: Partial<typeof ok>) => syncBannerState(online, { ...ok, ...sync });
    expect(state({ refused: 1 })).toEqual({ kind: 'syncError', pending: 1 });
    expect(state({ waiting: 2, refused: 2 })).toEqual({ kind: 'syncError', pending: 4 });
    expect(state({ failedPull: true })).toEqual({ kind: 'syncError', pending: 0 });
  });

  it('says offline with no connection or no internet, even when sync failed', () => {
    expect(syncBannerState({ isConnected: false, isInternetReachable: false }, ok)).toEqual({
      kind: 'offline',
    });
    expect(syncBannerState({ isConnected: true, isInternetReachable: false }, trying)).toEqual({
      kind: 'offline',
    });
  });

  it('treats a network state not yet known as online', () => {
    expect(syncBannerState({}, ok)).toBeNull();
    expect(syncBannerState({ isConnected: true }, trying)).toEqual({ kind: 'syncError', pending: 2 });
  });
});
