import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';

/** Older types that feel closest, for phones whose Android predates a type: a missing type throws. */
const OLDER: Partial<Record<Haptics.AndroidHaptics, Haptics.AndroidHaptics>> = {
  [Haptics.AndroidHaptics.Segment_Tick]: Haptics.AndroidHaptics.Clock_Tick,
  [Haptics.AndroidHaptics.Segment_Frequent_Tick]: Haptics.AndroidHaptics.Text_Handle_Move,
  [Haptics.AndroidHaptics.Text_Handle_Move]: Haptics.AndroidHaptics.Clock_Tick,
  [Haptics.AndroidHaptics.Toggle_On]: Haptics.AndroidHaptics.Context_Click,
  [Haptics.AndroidHaptics.Toggle_Off]: Haptics.AndroidHaptics.Context_Click,
  [Haptics.AndroidHaptics.Drag_Start]: Haptics.AndroidHaptics.Long_Press,
  [Haptics.AndroidHaptics.Confirm]: Haptics.AndroidHaptics.Long_Press,
  [Haptics.AndroidHaptics.Reject]: Haptics.AndroidHaptics.Long_Press,
  [Haptics.AndroidHaptics.Gesture_End]: Haptics.AndroidHaptics.Context_Click,
};

const unsupported = new Set<Haptics.AndroidHaptics>();

function playAndroid(type: Haptics.AndroidHaptics | undefined): void {
  while (type && unsupported.has(type)) type = OLDER[type];
  if (!type) return;
  const tried = type;
  Haptics.performAndroidHapticsAsync(tried).catch(() => {
    unsupported.add(tried);
    playAndroid(OLDER[tried]);
  });
}

// From a worklet, call these through scheduleOnRN.
function fire(android: Haptics.AndroidHaptics, ios?: () => Promise<void>): void {
  if (Platform.OS === 'android') playAndroid(android);
  else if (ios) ios().catch(() => {});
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
