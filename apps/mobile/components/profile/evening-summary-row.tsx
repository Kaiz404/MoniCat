import { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { useValue } from '@legendapp/state/react';
import type { HabitRhythm, UserPreferences } from '@repo/types';
import { Platform, View } from 'react-native';

import { saveSetting, SettingRow, SettingOption } from '@/components/profile/setting-row';
import { IconSymbol } from '@/components/ui/icon-symbol';
import { Press } from '@/components/ui/press';
import { Text } from '@/components/ui/text';
import { useThemeTokens } from '@/hooks/use-theme-tokens';
import { habitSettings } from '@/lib/habit/habit';
import { profilePreferences$ } from '@/lib/store';
import { tid } from '@/lib/test-ids';
import { RHYTHMS, clockWords } from '@repo/core';

/** Glossary time: "9:00 pm" from "21:00". */
export function reminderLabel(time: string): string {
  const [hours, minutes] = time.split(':').map(Number) as [number, number];
  return clockWords(hours, minutes);
}

const pad = (value: number) => String(value).padStart(2, '0');

const save = (patch: Partial<UserPreferences>) =>
  void saveSetting(patch, "Couldn't change the evening summary. Try again.");

function pickTime(time: string) {
  const [hours, minutes] = time.split(':').map(Number) as [number, number];
  const value = new Date();
  value.setHours(hours, minutes, 0, 0);
  DateTimePickerAndroid.open({
    mode: 'time',
    value,
    onChange: (event, date) => {
      if (event.type === 'set' && date) save({ habit_reminder_time: `${pad(date.getHours())}:${pad(date.getMinutes())}` });
    },
  });
}

export function EveningSummaryRow() {
  const tokens = useThemeTokens();
  const { rhythm, reminderTime } = useValue(() => habitSettings(profilePreferences$.get()));
  return (
    <SettingRow
      testID={tid('profile', 'evening-summary')}
      icon="bell-ring-outline"
      tint="lemon"
      title="Evening summary"
      meta={`${RHYTHMS[rhythm].label} at ${reminderLabel(reminderTime)}`}
      note="Moni sends today's spending at this time. Your chain counts on this rhythm."
    >
      {() => (
        <>
          {(Object.keys(RHYTHMS) as HabitRhythm[]).map((option) => (
            <SettingOption
              key={option}
              testID={tid('profile', 'rhythm', option)}
              selected={option === rhythm}
              accessibilityLabel={RHYTHMS[option].label}
              className="min-h-[56px]"
              onPress={() => {
                if (option !== rhythm) save({ habit_rhythm: option });
              }}
            >
              <Text
                variant="rowTitle"
                className="min-w-0 flex-1 text-foreground"
                numberOfLines={1}
              >
                {RHYTHMS[option].label}
              </Text>
            </SettingOption>
          ))}
          {Platform.OS === 'android' ? (
            <Press
              testID={tid('profile', 'reminder-time')}
              accessibilityLabel={`Time, ${reminderLabel(reminderTime)}`}
              className="min-h-[56px] flex-row items-center gap-3.5 px-[18px] py-3"
              onPress={() => pickTime(reminderTime)}
            >
              <Text
                variant="rowTitle"
                className="min-w-0 flex-1 text-foreground"
              >
                Time
              </Text>
              <View className="flex-row items-center gap-1">
                <Text
                  variant="body"
                  className="text-ink-2"
                >
                  {reminderLabel(reminderTime)}
                </Text>
                <IconSymbol
                  name="chevron-right"
                  size={20}
                  color={tokens.muted}
                />
              </View>
            </Press>
          ) : null}
        </>
      )}
    </SettingRow>
  );
}
