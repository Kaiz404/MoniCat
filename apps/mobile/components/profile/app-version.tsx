import Constants from 'expo-constants';
import * as Updates from 'expo-updates';
import { useState } from 'react';
// React Native's own Clipboard: expo-clipboard is a native module, which would need a new build.
import { Clipboard, View } from 'react-native';

import { Button } from '@/components/ui/button';
import { Press } from '@/components/ui/press';
import { Text } from '@/components/ui/text';
import { deviceCalendar } from '@/lib/dates/device-calendar';
import { formatTimeAgo } from '@/lib/dates/relative-time';
import { legendPersistPlugin } from '@/lib/mmkv/legend-store';
import { tid } from '@/lib/test-ids';
import { showToast } from '@/lib/toast/toast-store';
import { daysAgo } from '@repo/core';

/** Set by build-apk.sh and ota.sh; a development or e2e build has none. */
const COMMIT = process.env.EXPO_PUBLIC_COMMIT;

function versionLine(now: Date): string {
  const version = `Version ${Constants.expoConfig?.version ?? ''}`.trim();
  const named = COMMIT ? `${version} (${COMMIT.slice(0, 7)})` : version;
  const made = Updates.createdAt;
  if (!made) return named;
  const age =
    daysAgo(deviceCalendar.dayKey(made), deviceCalendar.dayKey(now)) ??
    formatTimeAgo(made, { now: now.getTime() });
  return `${named} from ${age}`;
}

function copyDetails() {
  Clipboard.setString(
    [
      `Version ${Constants.expoConfig?.version ?? 'unknown'}`,
      `Commit ${COMMIT ?? 'unknown'}`,
      `Update ${Updates.updateId ?? 'none'}`,
      `Runtime ${Updates.runtimeVersion ?? 'none'}`,
      `Channel ${Updates.channel ?? 'none'}`,
      `Made ${Updates.createdAt?.toISOString() ?? 'unknown'}`,
    ].join('\n'),
  );
  showToast({ text: 'Version copied' });
}

/** Resolves true once an update, or a rollback, is on the phone for the next start. */
async function downloadUpdate(): Promise<boolean> {
  const found = await Updates.checkForUpdateAsync();
  if (!found.isAvailable && !found.isRollBackToEmbedded) return false;
  const fetched = await Updates.fetchUpdateAsync();
  return fetched.isNew || fetched.isRollBackToEmbedded;
}

export function AppVersion() {
  const [now] = useState(() => new Date());
  const { isUpdatePending } = Updates.useUpdates();
  const [downloaded, setDownloaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const ready = downloaded || isUpdatePending;

  const check = async () => {
    setBusy(true);
    try {
      if (await downloadUpdate()) setDownloaded(true);
      // The server answers the same to an install too old to get updates, so this never says "up to date".
      else showToast({ text: 'No new update for this version' });
    } catch {
      showToast({ text: "Couldn't check for updates. Try again.", tone: 'removed' });
    } finally {
      setBusy(false);
    }
  };

  const restart = async () => {
    setBusy(true);
    try {
      // No background event comes before this restart, which may be into rolled-back JS.
      legendPersistPlugin.writeSnapshots();
      await Updates.reloadAsync();
    } catch {
      setBusy(false);
      showToast({ text: "Couldn't restart. Close MoniCat and open it again.", tone: 'removed' });
    }
  };

  return (
    <View className="items-center">
      <Press
        testID={tid('profile', 'version')}
        onPress={copyDetails}
        accessibilityHint="Copies the version details"
        pressedScale={1}
        hitSlop={{ top: 14, bottom: 6, left: 14, right: 14 }}
      >
        <Text
          variant="meta"
          className="text-center text-muted"
        >
          {versionLine(now)}
        </Text>
      </Press>
      {Updates.isEnabled ? (
        <Button
          testID={tid('profile', 'check-updates')}
          variant="tertiary"
          label={ready ? 'Restart to update' : 'Check for updates'}
          loading={busy}
          loadingLabel={ready ? 'Restarting' : 'Checking'}
          onPress={() => void (ready ? restart() : check())}
        />
      ) : null}
    </View>
  );
}
