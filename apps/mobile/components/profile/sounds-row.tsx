import { useValue } from '@legendapp/state/react';
import { updateProfilePreferences } from '@repo/data';
import { userPreferencesSchema } from '@repo/types';

import { ProfileRow } from '@/components/profile/profile-row';
import { Toggle } from '@/components/ui/toggle';
import { profilePreferences$ } from '@/lib/store';
import { supabase } from '@/lib/supabase/client';
import { tid } from '@/lib/test-ids';
import { showToast } from '@/lib/toast/toast-store';

async function saveSoundsOn(on: boolean) {
  const previous = profilePreferences$.peek();
  profilePreferences$.set({ ...userPreferencesSchema.parse(previous ?? {}), sounds_on: on });
  try {
    profilePreferences$.set(await updateProfilePreferences(supabase, { sounds_on: on }));
  } catch {
    profilePreferences$.set(previous);
    showToast({ text: "Couldn't change sounds. Try again.", tone: 'removed' });
  }
}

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
          onChange={(next) => void saveSoundsOn(next)}
        />
      }
    />
  );
}
