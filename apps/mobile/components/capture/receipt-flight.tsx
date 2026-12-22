import { Image } from 'expo-image';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { StyleSheet, View, type ViewInstance } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { tid } from '@/lib/test-ids';
import { springs } from '@repo/design';

/** A view's box in window coordinates, from `measureInWindow`. */
export type WindowFrame = {
  x: number;
  y: number;
  width: number;
  height: number;
};

export function measureFrame(
  view: ViewInstance | null,
  onFrame: (frame: WindowFrame) => void,
) {
  view?.measureInWindow((x, y, width, height) => {
    if (width > 0 && height > 0) onFrame({ x, y, width, height });
  });
}

export function receiptFlies(
  from: WindowFrame | null,
  reduceMotion: boolean,
): boolean {
  return from !== null && !reduceMotion;
}

type Phase = 'flying' | 'landing' | 'done';

export type ReceiptFlight = {
  flying: boolean;
  photo: { hidden: boolean; onFrame: (frame: WindowFrame) => void };
  stage: (page: ReactNode) => ReactNode;
};

export function useReceiptFlight(
  uri: string | null,
  from: WindowFrame | null,
): ReceiptFlight {
  const reduceMotion = useReducedMotion();
  const [phase, setPhase] = useState<Phase>(() =>
    uri && receiptFlies(from, reduceMotion) ? 'flying' : 'done',
  );
  const [to, setTo] = useState<WindowFrame | null>(null);
  const [origin, setOrigin] = useState<WindowFrame | null>(null);
  const root = useRef<ViewInstance>(null);

  const stage = (page: ReactNode) => (
    <View
      ref={root}
      collapsable={false}
      className="flex-1"
      onLayout={() => {
        if (phase !== 'done') measureFrame(root.current, setOrigin);
      }}
    >
      {page}
      {phase !== 'done' && uri && from && origin ? (
        <FlyingReceipt
          uri={uri}
          from={from}
          to={to}
          origin={origin}
          onPhase={setPhase}
        />
      ) : null}
    </View>
  );

  return {
    flying: phase === 'flying',
    photo: { hidden: phase === 'flying', onFrame: setTo },
    stage,
  };
}

function FlyingReceipt({
  uri,
  from,
  to,
  origin,
  onPhase,
}: {
  uri: string;
  from: WindowFrame;
  to: WindowFrame | null;
  origin: WindowFrame;
  onPhase: (phase: Phase) => void;
}) {
  const x = useSharedValue(from.x - origin.x);
  const y = useSharedValue(from.y - origin.y);
  const width = useSharedValue(from.width);
  const height = useSharedValue(from.height);
  const opacity = useSharedValue(1);

  useEffect(() => {
    if (!to) return;
    const land = (finished?: boolean) => {
      'worklet';
      if (!finished) return;
      scheduleOnRN(onPhase, 'landing');
      opacity.set(
        withTiming(0, { duration: 150 }, (faded) => {
          if (faded) scheduleOnRN(onPhase, 'done');
        }),
      );
    };
    x.set(withSpring(to.x - origin.x, springs.sheet));
    y.set(withSpring(to.y - origin.y, springs.sheet));
    width.set(withSpring(to.width, springs.sheet));
    height.set(withSpring(to.height, springs.sheet, land));
  }, [height, onPhase, opacity, origin, to, width, x, y]);

  const box = useAnimatedStyle(() => ({
    left: x.get(),
    top: y.get(),
    width: width.get(),
    height: height.get(),
    opacity: opacity.get(),
  }));

  return (
    <Animated.View
      testID={tid('capture', 'receipt', 'flight')}
      pointerEvents="none"
      aria-hidden
      className="absolute overflow-hidden rounded-tile bg-sand"
      style={box}
    >
      <Image
        source={{ uri }}
        contentFit="cover"
        contentPosition="center"
        style={StyleSheet.absoluteFill}
      />
    </Animated.View>
  );
}
