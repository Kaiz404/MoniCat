import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';

// From a worklet, call these through scheduleOnRN.
function fire(android: Haptics.AndroidHaptics, ios?: () => Promise<void>): void {
  if (Platform.OS === 'android') void Haptics.performAndroidHapticsAsync(android);
  else if (ios) void ios();
}

const lightImpact = () => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);

export const keypadTap = () => fire(Haptics.AndroidHaptics.Keyboard_Tap);

export const approve = () =>
  fire(Haptics.AndroidHaptics.Confirm, () =>
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success),
  );

export const notMine = () => fire(Haptics.AndroidHaptics.Reject, lightImpact);

export const thresholdOn = () => fire(Haptics.AndroidHaptics.Toggle_On, lightImpact);

export const thresholdOff = () => fire(Haptics.AndroidHaptics.Toggle_Off, lightImpact);

export const scrubStep = () => fire(Haptics.AndroidHaptics.Segment_Tick, Haptics.selectionAsync);

/** `dense`: points closer than a fingertip can tell apart play the lighter tick, so a fast drag hums, not rattles. */
export const chartStep = (dense: boolean) =>
  fire(
    dense ? Haptics.AndroidHaptics.Segment_Frequent_Tick : Haptics.AndroidHaptics.Segment_Tick,
    Haptics.selectionAsync,
  );

export const glidePickUp = () => fire(Haptics.AndroidHaptics.Drag_Start, lightImpact);

export const glideSnap = () => fire(Haptics.AndroidHaptics.Gesture_End, lightImpact);

export const toggleOn = () => fire(Haptics.AndroidHaptics.Toggle_On, Haptics.selectionAsync);

export const toggleOff = () => fire(Haptics.AndroidHaptics.Toggle_Off, Haptics.selectionAsync);

export const holdCommit = () =>
  fire(Haptics.AndroidHaptics.Confirm, () =>
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium),
  );

export const celebrate = () =>
  fire(Haptics.AndroidHaptics.Confirm, () =>
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success),
  );
