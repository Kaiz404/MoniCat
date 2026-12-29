import type { UserPreferences } from '@repo/types';
import { useState, type ReactNode } from 'react';
import { Modal } from 'react-native';

import { ProfileRow, type ProfileTint } from '@/components/profile/profile-row';
import { IconSymbol, type IconSymbolName } from '@/components/ui/icon-symbol';
import { Press } from '@/components/ui/press';
import { Sheet, SheetRows } from '@/components/ui/sheet/sheet';
import { useThemeTokens } from '@/hooks/use-theme-tokens';
import { saveHabitPreferences } from '@/lib/habit/habit';
import type { TestId } from '@/lib/test-ids';
import { showToast } from '@/lib/toast/toast-store';

/** Changes a setting at once. One that doesn't save goes back, and a toast says `failed`. */
export async function saveSetting(patch: Partial<UserPreferences>, failed: string) {
  if (!(await saveHabitPreferences(patch))) showToast({ text: failed, tone: 'removed' });
}

/** A Profile row whose choices open in a sheet, in a Modal so its scrim covers the Profile header. */
export function SettingRow({
  note,
  children,
  ...row
}: {
  testID: TestId;
  icon: IconSymbolName;
  tint: ProfileTint;
  title: string;
  meta?: string;
  value?: string;
  strongValue?: boolean;
  /** Under the sheet's title, which is the row's. */
  note: string;
  children: (close: () => void) => ReactNode;
}) {
  const [sheet, setSheet] = useState<'closed' | 'open' | 'closing'>('closed');
  const close = () => setSheet('closing');
  return (
    <>
      <ProfileRow
        {...row}
        chevron="down"
        onPress={() => setSheet('open')}
      />
      <Modal
        transparent
        visible={sheet !== 'closed'}
        animationType="none"
        statusBarTranslucent
        navigationBarTranslucent
        onRequestClose={close}
      >
        <Sheet
          open={sheet === 'open'}
          onDismiss={close}
          onExited={() => setSheet('closed')}
          size="fit"
          title={row.title}
          note={note}
          closeLabel="Close"
        >
          <SheetRows>{children(close)}</SheetRows>
        </Sheet>
      </Modal>
    </>
  );
}

export function SettingOption({
  testID,
  selected,
  accessibilityLabel,
  onPress,
  className = 'min-h-[66px]',
  children,
}: {
  testID: TestId;
  selected: boolean;
  accessibilityLabel: string;
  onPress: () => void;
  className?: string;
  children: ReactNode;
}) {
  const tokens = useThemeTokens();
  return (
    <Press
      testID={testID}
      accessibilityRole="radio"
      accessibilityState={{ selected }}
      accessibilityLabel={accessibilityLabel}
      className={`${className} flex-row items-center gap-3.5 px-[18px] py-3`}
      onPress={onPress}
    >
      {children}
      <IconSymbol
        name={selected ? 'radiobox-marked' : 'radiobox-blank'}
        size={24}
        color={selected ? tokens.foreground : tokens.muted}
      />
    </Press>
  );
}
