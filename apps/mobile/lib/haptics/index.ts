import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';

const A = Haptics.AndroidHaptics;

type Arrival = { since: 1 } | { since: 27 | 30 | 34; older: Haptics.AndroidHaptics | null };

/** The Android API level each type arrived in, since expo-haptics throws below it, and the nearest older feel. */
const ANDROID: Record<Haptics.AndroidHaptics, Arrival> = {
  [A.Clock_Tick]: { since: 1 },
  [A.Context_Click]: { since: 1 },
  [A.Keyboard_Tap]: { since: 1 },
  [A.Long_Press]: { since: 1 },
  [A.Virtual_Key]: { since: 1 },
  [A.Keyboard_Press]: { since: 27, older: A.Keyboard_Tap },
  [A.Keyboard_Release]: { since: 27, older: null },
  [A.Text_Handle_Move]: { since: 27, older: A.Clock_Tick },
  [A.Virtual_Key_Release]: { since: 27, older: null },
  [A.Confirm]: { since: 30, older: A.Long_Press },
  [A.Reject]: { since: 30, older: A.Virtual_Key },
  [A.Gesture_Start]: { since: 30, older: A.Context_Click },
  [A.Gesture_End]: { since: 30, older: A.Context_Click },
  [A.Drag_Start]: { since: 34, older: A.Long_Press },
  [A.No_Haptics]: { since: 34, older: null },
  [A.Segment_Tick]: { since: 34, older: A.Clock_Tick },
  [A.Segment_Frequent_Tick]: { since: 34, older: A.Text_Handle_Move },
  [A.Toggle_On]: { since: 34, older: A.Context_Click },
  [A.Toggle_Off]: { since: 34, older: A.Context_Click },
};

function playableOn(sdk: number, type: Haptics.AndroidHaptics | null): Haptics.AndroidHaptics | null {
  while (type) {
    const arrival = ANDROID[type];
    if (!('older' in arrival) || arrival.since <= sdk) return type;
    type = arrival.older;
  }
  return null;
}

// From a worklet, call these through scheduleOnRN.
function fire(android: Haptics.AndroidHaptics, ios?: () => Promise<void>): void {
  if (Platform.OS === 'android') {
    const type = playableOn(Platform.Version, android);
    if (type) Haptics.performAndroidHapticsAsync(type).catch(() => {});
  } else if (ios) ios().catch(() => {});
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
