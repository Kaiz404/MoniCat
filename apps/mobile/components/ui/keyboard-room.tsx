import { useEffect, useRef, useState } from 'react';
import { Keyboard, View, type ViewInstance } from 'react-native';
import Animated, { useAnimatedStyle, withSpring } from 'react-native-reanimated';

import { tid, type Screen } from '@/lib/test-ids';
import { springs } from '@repo/design';

const KEYBOARD_GAP = 12;

/**
 * Android pans only far enough to show the caret, leaving a bottom button under the keyboard. Put this
 * last on the page: its floor is the page's bottom, which no spring moves, so measuring mid-spring is safe.
 */
export function KeyboardRoom({ screen, active = true }: { screen: Screen; active?: boolean }) {
  const [room, setRoom] = useState(0);
  const floor = useRef<ViewInstance>(null);
  useEffect(() => {
    if (!active) return;
    const fit = () => {
      const keyboard = Keyboard.metrics();
      if (!keyboard) return;
      floor.current?.measureInWindow((_x, y, _width, height) => {
        setRoom(Math.max(y + height + KEYBOARD_GAP - keyboard.screenY, 0));
      });
    };
    fit();
    const show = Keyboard.addListener('keyboardDidShow', fit);
    const hide = Keyboard.addListener('keyboardDidHide', () => setRoom(0));
    return () => {
      show.remove();
      hide.remove();
      setRoom(0);
    };
  }, [active]);
  const roomStyle = useAnimatedStyle(() => ({
    height: withSpring(room, springs.sheet),
  }));
  return (
    <View ref={floor}>
      <Animated.View testID={tid(screen, 'keyboard-room')} style={roomStyle} />
    </View>
  );
}
