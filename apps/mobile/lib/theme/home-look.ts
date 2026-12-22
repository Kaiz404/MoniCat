import { useSyncExternalStore } from 'react';
import { Uniwind } from 'uniwind';
import {
  DEFAULT_BACKGROUND,
  DEFAULT_THEME,
  isBackgroundId,
  isThemeId,
  themeCssVariables,
  type BackgroundId,
  type ThemeId,
} from '@repo/design';

import { preferencesMMKV } from '@/lib/mmkv/preferences';

export const HOME_THEME_KEY = 'home-theme';
export const HOME_BACKGROUND_KEY = 'home-background';

export type HomeLook = { theme: ThemeId; background: BackgroundId };

function read(): HomeLook {
  const theme = preferencesMMKV.getString(HOME_THEME_KEY);
  const background = preferencesMMKV.getString(HOME_BACKGROUND_KEY);
  return {
    theme: isThemeId(theme) ? theme : DEFAULT_THEME,
    background: isBackgroundId(background) ? background : DEFAULT_BACKGROUND,
  };
}

let current: HomeLook | null = null;
const listeners = new Set<() => void>();

export function getHomeLook(): HomeLook {
  current ??= read();
  return current;
}

function write(next: HomeLook) {
  current = next;
  for (const listener of listeners) listener();
}

function applyTheme(id: ThemeId) {
  Uniwind.updateCSSVariables('light', themeCssVariables(id, 'light'));
  Uniwind.updateCSSVariables('dark', themeCssVariables(id, 'dark'));
}

export function setHomeTheme(theme: ThemeId): void {
  preferencesMMKV.set(HOME_THEME_KEY, theme);
  applyTheme(theme);
  write({ ...getHomeLook(), theme });
}

export function setHomeBackground(background: BackgroundId): void {
  preferencesMMKV.set(HOME_BACKGROUND_KEY, background);
  write({ ...getHomeLook(), background });
}

export function applyStoredHomeTheme(): void {
  const { theme } = getHomeLook();
  if (theme !== DEFAULT_THEME) applyTheme(theme);
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useHomeLook(): HomeLook {
  return useSyncExternalStore(subscribe, getHomeLook, getHomeLook);
}

export function resetHomeLookCache(): void {
  current = null;
}
