import { useValue } from '@legendapp/state/react';

import { ProfileRow } from '@/components/profile/profile-row';
import { saveSetting } from '@/components/profile/setting-row';
import { Toggle } from '@/components/ui/toggle';
import { profilePreferences$ } from '@/lib/store';
import { tid } from '@/lib/test-ids';

export function SoundsRow() {
  const on = useValue(() => profilePreferences$.get()?.sounds_on !== false);
  return (
    <ProfileRow
      icon="volume-high"
      tint="aqua"
      title="Sounds"
      accessory={
        <Toggle
          testID={tid('profile', 'sounds')}
          accessibilityLabel="Sounds"
          value={on}
          onChange={(next) => void saveSetting({ sounds_on: next }, "Couldn't change sounds. Try again.")}
        />
      }
    />
  );
}
