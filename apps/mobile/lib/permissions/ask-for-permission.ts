import { Linking } from 'react-native';

import { backInMoni } from '@/lib/back-in-moni';
import { openSheet } from '@/lib/sheet/sheet-store';

export type PermissionKind = 'microphone' | 'camera' | 'notifications';

/**
 * `not_now` when the user turned Moni's sheet down, so Android never asked. `denied` when Android
 * can still ask next time, `blocked` when only Settings can turn it on.
 */
export type PermissionAsk = 'granted' | 'not_now' | 'denied' | 'blocked';

type OsAnswer = { granted: boolean; canAskAgain: boolean };

/** Callers pass the expo module's read and request, so this file loads no native module. */
export type Permission = {
  kind: PermissionKind;
  read: () => Promise<OsAnswer>;
  request: () => Promise<OsAnswer>;
};

function outcome(answer: OsAnswer): PermissionAsk {
  if (answer.granted) return 'granted';
  return answer.canAskAgain ? 'denied' : 'blocked';
}

async function viaSettings(permission: Permission): Promise<PermissionAsk> {
  const back = backInMoni();
  await Linking.openSettings();
  await back;
  return (await permission.read()).granted ? 'granted' : 'blocked';
}

export async function askForPermission(
  permission: Permission,
  { explained = false }: { explained?: boolean } = {},
): Promise<PermissionAsk> {
  const before = await permission.read();
  if (before.granted) return 'granted';
  const blocked = !before.canAskAgain;
  if (!explained && !(await openSheet({ kind: 'permission', permission: permission.kind, blocked }))) {
    return 'not_now';
  }
  if (blocked) return viaSettings(permission);
  return outcome(await permission.request());
}

