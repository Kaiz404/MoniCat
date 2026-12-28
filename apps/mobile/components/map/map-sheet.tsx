import type { ReactNode } from 'react';
import { View } from 'react-native';
import Animated, {
  useAnimatedRef,
  useAnimatedStyle,
  useReducedMotion,
  useScrollOffset,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Press } from '@/components/ui/press';
import { tid } from '@/lib/test-ids';

type MapSheetProps = {
  collapsedTop: number;
  expandedTop: number;
  windowHeight: number;
  children: ReactNode;
};

const HANDLE = 34;

export function MapSheet({
  collapsedTop,
  expandedTop,
  windowHeight,
  children,
}: MapSheetProps) {
  const insets = useSafeAreaInsets();
  const scroll = useAnimatedRef<Animated.ScrollView>();
  const offset = useScrollOffset(scroll);
  const reduceMotion = useReducedMotion();
  const travel = Math.max(0, collapsedTop - expandedTop);
  const height = windowHeight - expandedTop;

  // A single native scroll consumes the spacer before scrolling the rows. Clip the fixed
  // viewport to the exposed part of the drawer so the map above it still receives touches.
  const sheetStyle = useAnimatedStyle(() => ({
    height: height - travel + Math.min(travel, Math.max(0, offset.value)),
  }));
  const toggle = () => scroll.current?.scrollTo({
    y: offset.value < travel / 2 ? travel : 0,
    animated: !reduceMotion,
  });

  return (
    <Animated.View
      className="absolute bottom-0 left-0 right-0 overflow-hidden rounded-t-sheet bg-canvas"
      style={[{ boxShadow: '0 12px 32px rgba(23,24,26,0.18)' }, sheetStyle]}
    >
      <Animated.ScrollView
        ref={scroll}
        testID={tid('map', 'sheet', 'scroll')}
        style={{ position: 'absolute', bottom: 0, left: 0, right: 0, height }}
        contentContainerStyle={{ minHeight: height + travel, paddingBottom: insets.bottom + 40 }}
        stickyHeaderIndices={[1]}
        snapToOffsets={[0, travel]}
        snapToEnd={false}
        bounces={false}
        overScrollMode="never"
        scrollEventThrottle={16}
        showsVerticalScrollIndicator={false}
      >
        <View style={{ height: travel }} />
        <View className="bg-canvas">
          <Press
            testID={tid('map', 'sheet', 'grabber')}
            accessibilityLabel="Expand or shrink the list"
            onPress={toggle}
            className="items-center pt-2.5"
            style={{ height: HANDLE }}
          >
            <View className="h-[5px] w-9 rounded-full bg-hairline" />
          </Press>
        </View>
        <View className="gap-3.5 px-5">
          {children}
        </View>
      </Animated.ScrollView>
    </Animated.View>
  );
}
