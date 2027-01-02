import { useCallback, useEffect, useState, type ComponentType } from 'react';
import { BackHandler, StyleSheet, View } from 'react-native';

import { RangeSheet } from '@/components/activity/range-sheet';
import { PlaceSheet } from '@/components/capture/place-sheet';
import { AppearanceDrawer } from '@/components/home/appearance-drawer';
import { DeleteAccountSheet } from '@/components/profile/delete-account-sheet';
import { CaptureChooserSheet } from '@/components/nav/capture-chooser';
import { BackgroundLocationSheet } from '@/components/sheets/background-location-sheet';
import { BalanceSheet } from '@/components/sheets/balance-sheet';
import { CategoriesSheet, CategoryPickerSheet } from '@/components/sheets/category-picker-sheet';
import { ConfirmSheet } from '@/components/sheets/confirm-sheet';
import { GridPickerSheet } from '@/components/sheets/grid-picker-sheet';
import { MerchantSheet } from '@/components/sheets/merchant-sheet';
import { NotificationAccessSheet } from '@/components/sheets/notification-access-sheet';
import { PermissionSheet } from '@/components/sheets/permission-sheet';
import { ReportSheet } from '@/components/sheets/report-sheet';
import { SettingsGuideSheet } from '@/components/sheets/settings-guide-sheet';
import { WaysSheet } from '@/components/sheets/ways-sheet';
import {
  ActivityKindSheet,
  ChoicesSheet,
  CurrencySheet,
  DateSheet,
  NotificationAppSheet,
  PersonSheet,
  TransactionTypeSheet,
  WalletSheet,
  WalletsSheet,
  WalletTypeSheet,
} from '@/components/sheets/option-picker-sheet';
import type { SheetKindProps } from '@/components/ui/sheet/sheet';
import {
  dismissSheet,
  useOpenSheet,
  type OpenSheet,
  type SheetKind,
} from '@/lib/sheet/sheet-store';

/** The tabs layout hosts these, so a pushed page slides in above the falling sheet. */
const UNDER_PAGES: ReadonlySet<SheetKind> = new Set(['chooser', 'appearance']);
const PAGE_STAYS_LIVE: ReadonlySet<SheetKind> = new Set(['appearance']);

const SHEETS: { [K in SheetKind]: ComponentType<SheetKindProps<K>> } = {
  category: CategoryPickerSheet,
  categories: CategoriesSheet,
  wallet: WalletSheet,
  wallets: WalletsSheet,
  currency: CurrencySheet,
  walletType: WalletTypeSheet,
  transactionType: TransactionTypeSheet,
  choices: ChoicesSheet,
  activityKind: ActivityKindSheet,
  date: DateSheet,
  notificationApp: NotificationAppSheet,
  chooser: CaptureChooserSheet,
  activityRange: RangeSheet,
  person: PersonSheet,
  merchant: MerchantSheet,
  place: PlaceSheet,
  balance: BalanceSheet,
  notificationAccess: NotificationAccessSheet,
  backgroundLocation: BackgroundLocationSheet,
  settingsGuide: SettingsGuideSheet,
  permission: PermissionSheet,
  gridPicker: function GridPicker({ request: { title, layout, selected, startPage }, ...sheet }) {
    return (
      <GridPickerSheet
        {...sheet}
        title={title}
        layout={layout}
        selectedId={selected}
        startPage={startPage}
      />
    );
  },
  deleteAccount: function DeleteAccount({ onPick, ...sheet }) {
    return (
      <DeleteAccountSheet
        {...sheet}
        onDeleted={() => onPick(true)}
      />
    );
  },
  report: ReportSheet,
  ways: WaysSheet,
  appearance: AppearanceDrawer,
  confirm: ConfirmSheet,
};

/**
 * The `root` layer sits above the root Stack, covering every page and the tab bar; the `tabs` layer
 * sits above the tab bar but under pushed pages, and holds the UNDER_PAGES kinds.
 */
export function SheetHost({
  layer = 'root',
}: {
  layer?: 'root' | 'tabs';
}) {
  const latest = useOpenSheet();
  const open =
    latest && UNDER_PAGES.has(latest.kind) === (layer === 'tabs')
      ? latest
      : null;
  const [shown, setShown] = useState<OpenSheet | null>(open);

  if (open && open !== shown) setShown(open);

  useEffect(() => {
    if (!open) return;
    const subscription = BackHandler.addEventListener(
      'hardwareBackPress',
      () => {
        dismissSheet();
        return true;
      },
    );
    return () => subscription.remove();
  }, [open]);

  const onExited = useCallback(() => {
    setShown((current) => (current === open ? current : null));
  }, [open]);

  if (!shown) return null;
  const live = PAGE_STAYS_LIVE.has(shown.kind);
  // `request` and `settle` always belong to `kind`, which a lookup by `kind` can't tell TypeScript.
  const Shown = SHEETS[shown.kind] as ComponentType<
    Omit<SheetKindProps<SheetKind>, 'onPick'> & { onPick: OpenSheet['settle'] }
  >;

  return (
    <View
      style={StyleSheet.absoluteFill}
      pointerEvents={open ? (live ? 'box-none' : 'auto') : 'none'}
      // Without this, Fabric flattens the View while it is 'auto' and builds it for 'none', which
      // moves the closing sheet to a new parent. A Google MapView re-attached that way builds new
      // map renderers that are never destroyed, about 10 MB each.
      collapsable={false}
    >
      <View
        key={shown.id}
        style={StyleSheet.absoluteFill}
        pointerEvents={live ? 'box-none' : 'auto'}
      >
        <Shown
          open={shown === open}
          onDismiss={dismissSheet}
          onExited={onExited}
          request={shown.request}
          onPick={shown.settle}
        />
      </View>
    </View>
  );
}
