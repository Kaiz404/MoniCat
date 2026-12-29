import {
  type StoredRow,
  nextWalletOrder,
  planWalletCreate,
  planWalletDelete,
  planWalletEdit,
  planWalletOrder,
  toFinanceWallet,
  type FinanceWallet,
  type WalletEdit,
} from '@repo/core';
import { syncState } from '@legendapp/state';
import { wallets$ } from '@/lib/store';
import { getRecordValues, isActive, patchRow } from '@/lib/store/helpers';
import { commit, ledgerView, planContext } from '@/lib/store/writes';
import { getUserId } from '@/lib/supabase/client';
import { recordSourceLinked } from '@/lib/notifications/capture-health';
import { clearDefaultWalletIfDeleted } from '@/lib/wallets/default-wallet';
import type { CreateWallet, UpdateWallet } from '@repo/types';

type WalletRow = StoredRow<'wallets'>;

/** Before the first pull, or after a failed one, the phone may not know about a wallet linked elsewhere. */
export function walletsArePulled(): boolean {
  const state$ = syncState(wallets$);
  return state$.isLoaded.peek() && !state$.error.peek();
}

export async function getWallets(): Promise<FinanceWallet[]> {
  const userId = await getUserId();
  if (!userId) throw new Error('User ID required');

  return getRecordValues<WalletRow>(wallets$)
    .filter((w) => w.user_id === userId && isActive(w.is_active))
    .sort((a, b) => (a.display_order ?? 0) - (b.display_order ?? 0))
    .flatMap((w) => toFinanceWallet(w) ?? []);
}

export async function createWallet(data: CreateWallet): Promise<void> {
  commit(planWalletCreate(data, await planContext(), nextWalletOrder(ledgerView())));
  if (data.notificationPackage) recordSourceLinked(data.notificationPackage);
}

export async function editWallet(id: string, edit: WalletEdit): Promise<void> {
  commit(planWalletEdit(id, edit, ledgerView(), await planContext()));
}

/** What a wallet records on its own: the app its alerts come from, and where a payment happened. */
type WalletCapture = Pick<
  UpdateWallet,
  'notificationPackage' | 'notificationAppLabel' | 'notificationAccountHint' | 'recordLocation'
>;

export async function updateWallet(id: string, data: WalletCapture): Promise<void> {
  const now = new Date().toISOString();
  const patch: Partial<WalletRow> = { updated_at: now };
  if (data.notificationPackage !== undefined) patch.notification_package = data.notificationPackage;
  if (data.notificationAppLabel !== undefined) patch.notification_app_label = data.notificationAppLabel;
  if (data.notificationAccountHint !== undefined) patch.notification_account_hint = data.notificationAccountHint;
  if (data.recordLocation !== undefined) patch.record_location = data.recordLocation;

  const linked = (wallets$[id].peek() as WalletRow | undefined)?.notification_package;
  if (data.notificationPackage && data.notificationPackage !== linked) {
    recordSourceLinked(data.notificationPackage, now);
  }
  patchRow(wallets$, id, patch);
}

export function confirmWalletBalance(id: string, at: string | null = new Date().toISOString()): void {
  patchRow(wallets$, id, { balance_confirmed_at: at, updated_at: new Date().toISOString() });
}

export function reorderWallets(order: readonly string[]): void {
  commit(planWalletOrder(order, ledgerView(), { now: new Date().toISOString() }));
}

export async function deleteWallet(id: string) {
  commit(planWalletDelete(id, ledgerView(), await planContext()));
  await clearDefaultWalletIfDeleted(id);
}
