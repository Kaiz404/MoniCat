import Constants from 'expo-constants';
import * as Updates from 'expo-updates';
import { useState } from 'react';
import { View } from 'react-native';

import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { deviceCalendar } from '@/lib/dates/device-calendar';
import { tid } from '@/lib/test-ids';
import { showToast } from '@/lib/toast/toast-store';
import { clockTime, shortDate } from '@repo/core';

function versionLine(): string {
  const version = `Version ${Constants.expoConfig?.version ?? ''}`.trim();
  const made = Updates.createdAt;
  if (!made) return version;
  const day = deviceCalendar.dayKey(made);
  const withYear = day.slice(0, 4) !== deviceCalendar.dayKey(new Date()).slice(0, 4);
  return `${version} from ${shortDate(day, withYear)}, ${clockTime(made, deviceCalendar)}`;
}

/** Resolves true once an update, or a rollback, is on the phone for the next start. */
async function downloadUpdate(): Promise<boolean> {
  const found = await Updates.checkForUpdateAsync();
  if (!found.isAvailable && !found.isRollBackToEmbedded) return false;
  const fetched = await Updates.fetchUpdateAsync();
  return fetched.isNew || fetched.isRollBackToEmbedded;
}

export function AppVersion() {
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
      await Updates.reloadAsync();
    } catch {
      setBusy(false);
      showToast({ text: "Couldn't restart. Close MoniCat and open it again.", tone: 'removed' });
    }
  };

  return (
    <View className="items-center">
      <Text
        testID={tid('profile', 'version')}
        variant="meta"
        className="text-center text-muted"
      >
        {versionLine()}
      </Text>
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
