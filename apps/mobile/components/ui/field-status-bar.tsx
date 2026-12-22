import { useIsFocused } from 'expo-router';
import { StatusBar } from 'expo-status-bar';

export function FieldStatusBar() {
  return useIsFocused() ? <StatusBar style="light" /> : null;
}
