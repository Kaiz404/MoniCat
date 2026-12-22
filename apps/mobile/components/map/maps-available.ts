import MoniAndroidApps from '@/modules/moni-android-apps';

/**
 * False only when Android says this build has no Maps key, because a MapView then crashes the app.
 * It reads the installed manifest, not the app config. iOS, web and older builds have no answer and keep the map.
 */
export function mapsAvailable(): boolean {
  return MoniAndroidApps.hasGoogleMapsKey?.() ?? true;
}
