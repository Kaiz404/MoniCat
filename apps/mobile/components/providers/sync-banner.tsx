import { useSelector } from '@legendapp/state/react';
import { useNetworkState } from 'expo-network';
import { useState } from 'react';

import { Banner } from '@/components/ui/banner';
import { store } from '@/lib/store';
import { syncBannerState } from '@/lib/store/sync-banner-state';
import { tid, type Screen } from '@/lib/test-ids';
import { showToast } from '@/lib/toast/toast-store';

export function SyncBanner({
  screen,
  className,
}: {
  screen: Screen;
  className?: string;
}) {
  const network = useNetworkState();
  const writes = useSelector(() => store.writes$.get());
  const failedPull = useSelector(() => Object.values(store.refusedPulls$.get()).some(Boolean));
  const [retrying, setRetrying] = useState(false);
  const banner = syncBannerState(network, { failedPull, ...writes });
  if (!banner) return null;
  if (banner.kind === 'offline') {
    return (
      <Banner
        tone="offline"
        className={className}
        title="You're offline."
        body="New spends save here and sync later."
      />
    );
  }
  const { pending } = banner;
  const retry = async () => {
    setRetrying(true);
    const synced = await store.retryNow().catch(() => false);
    setRetrying(false);
    showToast(
      synced
        ? { text: 'Synced' }
        : { text: "Still couldn't sync. Try again later.", tone: 'removed', icon: 'sync-alert' },
    );
  };
  return (
    <Banner
      tone="syncError"
      className={className}
      title={
        pending > 0
          ? `Couldn't sync ${pending} ${pending === 1 ? 'change' : 'changes'}.`
          : "Couldn't sync."
      }
      body={pending > 1 ? "They're safe on this phone." : "It's safe on this phone."}
      action={{
        testID: tid(screen, 'sync', 'retry'),
        label: 'Retry',
        busy: retrying,
        onPress: () => void retry(),
      }}
    />
  );
}
