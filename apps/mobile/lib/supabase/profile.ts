import { syncState, when } from '@legendapp/state';
import { fetchProfilePreferences, updateProfilePreferences } from '@repo/data';
import type { UserPreferences } from '@repo/types';
import { deviceZone } from '@/lib/dates/device-calendar';
import { authReady$, profilePreferences$ } from '@/lib/store';
import { supabase } from '@/lib/supabase/client';

const STORE_WAIT_MS = 8_000;

/** The store holds back `authReady$` until the next account is in, so a wait never answers with the last account's profile. */
export async function getProfilePreferences(): Promise<UserPreferences> {
  const landed = when(() => authReady$.get() && syncState(profilePreferences$).isLoaded.get());
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timedOut = new Promise<false>((resolve) => {
    timer = setTimeout(() => resolve(false), STORE_WAIT_MS);
  });
  const inStore = await Promise.race([landed.then(() => true), timedOut]);
  clearTimeout(timer);
  const stored = inStore ? profilePreferences$.peek() : undefined;
  return stored ?? fetchProfilePreferences(supabase);
}

export async function ensureFinanceTimezone(): Promise<string> {
  const current = await getProfilePreferences();
  if (current.finance_timezone) return current.finance_timezone;
  const timezone = deviceZone();
  profilePreferences$.set(await updateProfilePreferences(supabase, { finance_timezone: timezone }));
  return timezone;
}
