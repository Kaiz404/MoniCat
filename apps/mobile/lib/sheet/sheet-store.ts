import { useSyncExternalStore } from 'react';
import { Keyboard } from 'react-native';
import type { MinorAmount, TransactionType } from '@repo/types';

import type { IconSymbolName } from '@/components/ui/icon-symbol';
import type { WalletKind } from '@/constants/wallet-form';
import type { GridLayout } from '@/lib/dates/grid-pages';
import type { PlacePick } from '@/lib/capture/entry-place';
import type { PastPlaceInput } from '@/lib/capture/place-search';
import type { LocationRoute } from '@/lib/location/background-location';
import type { SettingsGuide } from '@/lib/notifications/battery';
import type { PermissionKind } from '@/lib/permissions/ask-for-permission';
import type { ActivityKind, ActivityRange, LatLng, MerchantChoice } from '@repo/core';
import type { TransactionLocationSnapshot } from '@/lib/transactions/prefetch-location';
export type CategoryTile = {
  id: string;
  name: string;
  icon: string | null;
  color: string | null;
  spentMinor: MinorAmount;
  budgetMinor: MinorAmount | null;
};

export type WalletOption = {
  id: string;
  name: string;
  currency: string;
  type: string | null;
  icon: string | null;
  color: string | null;
  cardStyleId: string | null;
};

type NotificationApp = { packageName: string; label: string };

export type ReportSubject =
  | { kind: 'problem' }
  | { kind: 'ai_answer'; answer: string; question: string | null; chatMessageId: string };

export type CaptureChoice = 'type' | 'scan' | 'say' | 'ask';

type Sheets = {
  category: {
    request: {
      title: string;
      currency: string;
      categories: CategoryTile[];
      selectedId: string | null;
      /** Best first, from `guessCategory`: shown above the grid under Suggested while nothing is picked. */
      suggestedIds?: readonly string[];
      /** The sheet closes before it runs. */
      onCreate?: () => void;
      /** The sheet closes before each runs. */
      onTransfer?: () => void;
      onDebtPayment?: () => void;
    };
    result: string;
  };
  /** Several categories, applied together. An empty list means every category. */
  categories: {
    request: {
      title: string;
      currency: string;
      categories: CategoryTile[];
      selectedIds: readonly string[];
    };
    result: { categoryIds: string[] };
  };
  wallet: {
    request: {
      title: string;
      wallets: WalletOption[];
      /** Null picks the none row when there is one; left out, nothing is picked yet. */
      selectedId?: string | null;
      emptyMessage?: string;
      note?: string;
      /** Adds a first row that resolves to `walletId: null`. */
      noneLabel?: string;
      noneIcon?: IconSymbolName;
      suggestedId?: string | null;
    };
    result: { walletId: string | null };
  };
  /** Several wallets, applied together. An empty list means every wallet. */
  wallets: {
    request: {
      title: string;
      wallets: WalletOption[];
      selectedIds: readonly string[];
    };
    result: { walletIds: string[] };
  };
  /** `markMain: false` names no main currency, for the guide's first wallet, which picks it. */
  currency: { request: { selected: string; markMain?: boolean }; result: string };
  walletType: { request: { selected: WalletKind }; result: WalletKind };
  transactionType: { request: { selected: TransactionType | null }; result: TransactionType };
  /** A short list of plain choices ticked together, such as the Debts filters. An empty list means every choice. */
  choices: {
    request: {
      title: string;
      options: { id: string; label: string; meta?: string; icon: IconSymbolName }[];
      selectedIds: readonly string[];
    };
    result: { ids: string[] };
  };
  activityKind: { request: { selected: ActivityKind }; result: ActivityKind };
  notificationApp: {
    request: {
      selected: string | null;
      selectedLabel?: string | null;
      walletId?: string | null;
    };
    result: { app: NotificationApp | null };
  };
  /** Dates are local `YYYY-MM-DD`. */
  date: { request: { selected: string }; result: string };
  chooser: { request: object; result: CaptureChoice };
  /**
   * Activity's dates. Resolves to the dates, null for all time. `editing` asks the caller to
   * pick one end and open the sheet again, for a platform whose date picker is itself a sheet.
   */
  activityRange: {
    /** `allTime` is the days All time covers, what From and To show while no dates are set. */
    request: { range: ActivityRange | null; allTime: ActivityRange };
    result:
      | { range: ActivityRange | null }
      | { editing: keyof ActivityRange; draft: ActivityRange };
  };
  person: {
    request: { title: string; people: string[]; selected: string };
    result: string;
  };
  /** Resolves to the name picked, null for none. */
  merchant: {
    request: {
      type: 'expense' | 'income';
      choices: readonly MerchantChoice[];
      selectedId: string | null;
      /** The bank's code, when its alerts can all take the name; `on` is where the switch starts. */
      always: { code: string; on: boolean } | null;
    };
    result: { name: string | null; always: boolean };
  };
  place: {
    request: {
      start: TransactionLocationSnapshot | null;
      /** With no `start`, where the map opens. Nothing is picked there. */
      near?: LatLng | null;
      past: PastPlaceInput;
    };
    result: PlacePick;
  };
  balance: {
    request: { currency: string; balanceMinor: MinorAmount };
    result: MinorAmount;
  };
  notificationAccess: { request: object; result: true };
  backgroundLocation: { request: { route: LocationRoute }; result: true };
  settingsGuide: { request: { guide: SettingsGuide }; result: true };
  /** `blocked`: only Settings can turn it on. */
  permission: { request: { permission: PermissionKind; blocked: boolean }; result: true };
  gridPicker: {
    request: { title: string; layout: GridLayout; selected: string | null; startPage: number };
    result: string;
  };
  /**
   * Profile's Delete your account. `onDeleted` runs once the account is gone, even when the sheet
   * was dismissed or replaced while the deletion was out.
   */
  deleteAccount: { request: { userId: string | null; onDeleted: () => Promise<void> }; result: true };
  report: { request: { subject: ReportSubject }; result: true };
  ways: {
    request: {
      title: string;
      message?: string;
      ways: { id: string; label: string; icon: IconSymbolName | 'moni' }[];
    };
    result: string;
  };
  appearance: { request: object; result: true };
  confirm: {
    request: {
      title: string;
      message?: string;
      confirmLabel: string;
      cancelLabel?: string;
      destructive?: boolean;
    };
    result: true;
  };
};

export type SheetKind = keyof Sheets;
export type SheetRequest = {
  [K in SheetKind]: { kind: K } & Sheets[K]['request'];
}[SheetKind];
export type SheetRequestOf<K extends SheetKind> = Extract<SheetRequest, { kind: K }>;
export type SheetResult<K extends SheetKind> = Sheets[K]['result'];

export type OpenSheet = {
  [K in SheetKind]: {
    id: number;
    kind: K;
    request: SheetRequestOf<K>;
    settle: (result: SheetResult<K> | null) => void;
  };
}[SheetKind];

let current: OpenSheet | null = null;
let nextId = 1;
const listeners = new Set<() => void>();

function emit() {
  listeners.forEach((listener) => listener());
}

function close(id: number) {
  if (current?.id !== id) return false;
  current = null;
  // Android hands a closing sheet's focused field's keyboard to the page's first field, where it hides
  // the page's main button and eats the next tap.
  Keyboard.dismiss();
  emit();
  return true;
}

/**
 * Opens a sheet and resolves with the user's pick, or `null` when the sheet
 * is dismissed or replaced by another `openSheet`.
 */
export function openSheet<R extends SheetRequest>(
  request: R,
): Promise<SheetResult<R['kind']> | null> {
  // Pages use keyboardShouldPersistTaps="handled", so a focused field keeps the keyboard up as the
  // sheet opens.
  Keyboard.dismiss();
  dismissSheet();
  const id = nextId++;
  return new Promise((resolve) => {
    current = {
      id,
      kind: request.kind,
      request,
      settle: (result: SheetResult<R['kind']> | null) => {
        if (close(id)) resolve(result);
      },
    } as OpenSheet;
    emit();
  });
}

export function dismissSheet() {
  current?.settle(null);
}

export function getOpenSheet() {
  return current;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useOpenSheet() {
  return useSyncExternalStore(subscribe, getOpenSheet, getOpenSheet);
}
