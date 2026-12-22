import { router } from 'expo-router';

import { backInMoni } from '@/lib/back-in-moni';
import { askForBackgroundLocation } from '@/lib/location/background-location';
import { askForBatteryExemption } from '@/lib/notifications/battery';
import {
  openNotificationListenerSettings,
  readNotificationListenerPermission,
} from '@/lib/notifications/permission';
import { markGuideStep } from '@/lib/onboarding/guide-store';
import { openSheet } from '@/lib/sheet/sheet-store';
import { updateWallet } from '@/lib/supabase/wallets';
import type { WalletAlertLink } from '@/lib/wallets/wallet-link';

async function notificationAccess(): Promise<boolean> {
  if ((await readNotificationListenerPermission()) === 'authorized') return true;
  if (!(await openSheet({ kind: 'notificationAccess' }))) return false;
  const back = backInMoni();
  openNotificationListenerSettings();
  await back;
  return (await readNotificationListenerPermission()) === 'authorized';
}

export async function continueAlerts(walletId: string, link: WalletAlertLink): Promise<void> {
  if (!link.notificationPackage) {
    const pick = await openSheet({ kind: 'notificationApp', selected: null, selectedLabel: null, walletId });
    if (!pick?.app) return;
    await updateWallet(walletId, {
      notificationPackage: pick.app.packageName,
      notificationAppLabel: pick.app.label,
    });
    await askForBackgroundLocation();
  }
  if (!(await notificationAccess())) return;
  markGuideStep('alerts', 'done');
  await runBatteryStep();
}

let battery: Promise<void> | null = null;

/** A second tap while it runs joins the first, since a second sheet would settle the first as Not now. */
export function runBatteryStep(): Promise<void> {
  battery ??= (async () => {
    markGuideStep('battery', await askForBatteryExemption());
    router.dismissTo('/');
  })().finally(() => {
    battery = null;
  });
  return battery;
}
