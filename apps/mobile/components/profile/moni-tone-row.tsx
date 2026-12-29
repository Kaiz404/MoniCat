import { useValue } from '@legendapp/state/react';
import { type MoniTone } from '@repo/types';
import { View } from 'react-native';

import { PROFILE_TINT_CLASS, type ProfileTint } from '@/components/profile/profile-row';
import { saveSetting, SettingRow, SettingOption } from '@/components/profile/setting-row';
import { RowText } from '@/components/transaction/row-text';
import { IconSymbol, type IconSymbolName } from '@/components/ui/icon-symbol';
import { useThemeTokens } from '@/hooks/use-theme-tokens';
import { profilePreferences$ } from '@/lib/store';
import { tid } from '@/lib/test-ids';

const TONES: Record<MoniTone, { title: string; meta: string; icon: IconSymbolName; tint: ProfileTint }> = {
  friendly: { title: 'Friendly', meta: 'Warm and short, with a kind word', icon: 'emoticon-happy-outline', tint: 'mint' },
  direct: { title: 'Straight to the point', meta: 'Just the answer and its number', icon: 'target', tint: 'aqua' },
  playful: { title: 'Playful', meta: 'Short, with a little joke', icon: 'party-popper', tint: 'lemon' },
};

export function MoniToneRow() {
  const tokens = useThemeTokens();
  const picked = useValue(() => profilePreferences$.get()?.moni_tone ?? 'friendly');
  return (
    <SettingRow
      testID={tid('profile', 'moni-tone')}
      icon="chat-processing-outline"
      tint="mint"
      title="Moni's tone"
      value={TONES[picked].title}
      note="How Moni sounds in chat. The numbers stay the same."
    >
      {(close) =>
        (Object.keys(TONES) as MoniTone[]).map((tone) => {
          const entry = TONES[tone];
          return (
            <SettingOption
              key={tone}
              testID={tid('profile', 'tone', tone)}
              selected={tone === picked}
              accessibilityLabel={`${entry.title}, ${entry.meta}`}
              onPress={() => {
                close();
                if (tone !== picked) void saveSetting({ moni_tone: tone }, "Couldn't change Moni's tone. Try again.");
              }}
            >
              <View
                className={`h-[42px] w-[42px] items-center justify-center rounded-full ${PROFILE_TINT_CLASS[entry.tint]}`}
              >
                <IconSymbol
                  name={entry.icon}
                  size={22}
                  color={tokens.onCategory}
                />
              </View>
              <RowText
                title={entry.title}
                meta={entry.meta}
              />
            </SettingOption>
          );
        })
      }
    </SettingRow>
  );
}
