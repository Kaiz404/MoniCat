import { requireOptionalNativeModule } from 'expo';
import * as SplashScreen from 'expo-splash-screen';
import { useSyncExternalStore } from 'react';
import { Platform } from 'react-native';

/** Android fades its native splash and never says when the fade ends, so Moni cuts it onto `SplashVeil`, a drawn copy whose fade Moni owns. */
/** As app.json's expo-splash-screen plugin draws it, light and dark; a test holds them equal. */
export const SPLASH = { backgroundColor: '#236B47', imageWidth: 200, fadeMs: 300 } as const;

const veiled = Platform.OS === 'android' && requireOptionalNativeModule('ExpoSplashScreen') != null;

let gone = !veiled;
let screenDrawn = false;
const listeners = new Set<() => void>();

export function holdSplash(): void {
  void SplashScreen.preventAutoHideAsync();
}

/** A warm remount (Android 11 and older relaunch after Back) comes up under a fresh native splash, so it is veiled again. */
export function coverSplash(): boolean {
  if (!veiled) return false;
  SplashScreen.setOptions({ duration: 0 });
  gone = false;
  screenDrawn = false;
  return true;
}

export function hideNativeSplash(): void {
  SplashScreen.hide();
}

export function markSplashGone(): void {
  if (gone) return;
  gone = true;
  listeners.forEach((listener) => listener());
}

/** The veil fades over the first laid-out screen, never over an empty window. */
export function markFirstScreenDrawn(): void {
  if (screenDrawn) return;
  screenDrawn = true;
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useSplashGone(): boolean {
  return useSyncExternalStore(subscribe, () => gone);
}

export function useFirstScreenDrawn(): boolean {
  return useSyncExternalStore(subscribe, () => screenDrawn);
}
