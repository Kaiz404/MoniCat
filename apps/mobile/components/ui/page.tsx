import { router, useFocusEffect } from 'expo-router';
import {
  createContext,
  forwardRef,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import { ScrollView, View, type ScrollViewInstance, type ScrollViewProps } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  type SharedValue,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { HeaderIconButton } from '@/components/ui/header-icon-button';
import { useHoldMenuOpen } from '@/components/ui/hold-menu';
import { Press } from '@/components/ui/press';
import { Text } from '@/components/ui/text';
import { UserAvatar } from '@/components/ui/user-avatar';
import { tid, type Screen } from '@/lib/test-ids';
import { holdToastFloor } from '@/lib/toast/toast-store';
import { springs } from '@repo/design';

export type PageHeader =
  | {
      kind: 'home';
      initial: string;
      photoUrl: string | null;
      date: string;
      greeting: string;
      onAvatarPress: () => void;
      trailing?: ReactNode;
    }
  | { kind: 'tabRoot'; title: string; trailing?: ReactNode }
  | {
      kind: 'pushed';
      title: string;
      subtitle?: string;
      mark?: ReactNode;
      titleTag?: ReactNode;
      trailing?: ReactNode;
      onBack?: () => void;
      onBand?: 'on-category' | 'foreground';
    }
  | {
      kind: 'task';
      title: string;
      subtitle?: string;
      trailing?: ReactNode;
      onClose?: () => void;
      onField?: { overline: string };
    }
  | { kind: 'bare' };

export type PageProps = PageHeader & {
  /** Prefixes the header controls' testIDs: `<screen>.back`, `<screen>.avatar`. */
  screen: Screen;
  /** The page must then render its content in a `PageScroll`, which draws the header. */
  headerScrolls?: boolean;
  backdrop?: ReactNode;
  children: ReactNode;
};

/** The header row (44) and the 12 under it, below the status-bar padding. */
export const PAGE_HEADER_HEIGHT = 56;

export function usePageContentTop() {
  return useSafeAreaInsets().top + PAGE_HEADER_HEIGHT;
}

export function Page(props: PageProps) {
  const insets = useSafeAreaInsets();
  const onTab = props.kind === 'home' || props.kind === 'tabRoot';
  const lift = useSharedValue(0);
  const lifted = useAnimatedStyle(() => ({
    transform: [{ translateY: -lift.get() }],
  }));
  const header = (
    <View style={{ paddingTop: insets.top }}>
      <View className="h-11 flex-row items-center gap-3 px-5">
        <HeaderRow {...props} />
      </View>
    </View>
  );
  return (
    <PageLift.Provider value={lift}>
      <ScrollingHeader.Provider
        value={props.headerScrolls ? { header, backdrop: props.backdrop ?? null } : null}
      >
        <View className="flex-1 bg-canvas">
          <Animated.View
            className="flex-1"
            style={[
              { paddingBottom: onTab ? 0 : insets.bottom },
              lifted,
            ]}
          >
            {props.headerScrolls ? (
              props.children
            ) : (
              <>
                {header}
                <View className="flex-1 pt-3">{props.children}</View>
              </>
            )}
          </Animated.View>
          {props.headerScrolls && !props.backdrop ? <StatusBarScrim shown /> : null}
        </View>
      </ScrollingHeader.Provider>
    </PageLift.Provider>
  );
}

export function StatusBarScrim({ shown }: { shown: boolean }) {
  const insets = useSafeAreaInsets();
  const opacity = useSharedValue(shown ? 1 : 0);
  useEffect(() => {
    opacity.set(withSpring(shown ? 1 : 0, springs.control));
  }, [opacity, shown]);
  const faded = useAnimatedStyle(() => ({ opacity: opacity.get() }));
  return (
    <Animated.View
      pointerEvents="none"
      className="absolute left-0 right-0 top-0 bg-canvas"
      style={[{ height: insets.top }, faded]}
    />
  );
}

const ScrollingHeader = createContext<{ header: ReactNode; backdrop: ReactNode } | null>(null);

/** Content `onLayout` y values are relative to the content under the header: add `usePageContentTop()` to scroll to one. */
export const PageScroll = forwardRef<ScrollViewInstance, ScrollViewProps>(
  function PageScroll(
    { children, contentContainerClassName, className, scrollEnabled, ...rest },
    ref,
  ) {
    const scrolling = useContext(ScrollingHeader);
    const holding = useHoldMenuOpen();
    return (
      <ScrollView
        ref={ref}
        className={className ?? 'flex-1'}
        {...rest}
        scrollEnabled={(scrollEnabled ?? true) && !holding}
      >
        {scrolling?.backdrop}
        {scrolling?.header}
        <View className={`pt-3 ${contentContainerClassName ?? ''}`}>
          {children}
        </View>
      </ScrollView>
    );
  },
);

export function PageActions({ children }: { children: ReactNode }) {
  const [height, setHeight] = useState(0);
  useFocusEffect(
    useCallback(() => (height > 0 ? holdToastFloor(height) : undefined), [height]),
  );
  return (
    <View
      onLayout={(event) => setHeight(event.nativeEvent.layout.height)}
      className="min-h-[81px] flex-row items-center gap-2 border-t border-sand-light bg-canvas px-5 py-3"
    >
      {children}
    </View>
  );
}

const PageLift = createContext<SharedValue<number> | null>(null);

/** Android's pan only keeps the caret visible, which leaves an open field's Save under the keyboard. */
export function usePageLift() {
  const lift = useContext(PageLift);
  return {
    current: () => lift?.get() ?? 0,
    to: (by: number) => {
      if (lift) lift.set(withSpring(by, springs.sheet));
    },
  };
}

function Trailing({ children }: { children: ReactNode }) {
  return children ? (
    <View className="flex-row items-center gap-2">{children}</View>
  ) : null;
}

function HeaderRow(props: PageProps) {
  switch (props.kind) {
    case 'home':
      return (
        <>
          <Press
            testID={tid(props.screen, 'avatar')}
            onPress={props.onAvatarPress}
            accessibilityLabel="Profile and settings"
            radius={{ rest: 16, pressed: 12 }}
            hitSlop={2}
            className="h-11 w-11"
          >
            <UserAvatar
              initial={props.initial}
              photoUrl={props.photoUrl}
              size="header"
              onField
            />
          </Press>
          <View className="min-w-0 flex-1">
            <Text
              variant="meta"
              className="text-on-field-2"
              numberOfLines={1}
            >
              {props.date}
            </Text>
            <Text
              variant="rowTitle"
              className="text-on-field"
              numberOfLines={1}
            >
              {props.greeting}
            </Text>
          </View>
          <Trailing>{props.trailing}</Trailing>
        </>
      );
    case 'tabRoot':
      return (
        <>
          <Text
            testID={tid(props.screen, 'title')}
            variant="screenTitle"
            className="flex-1 text-foreground"
            accessibilityRole="header"
            numberOfLines={1}
            adjustsFontSizeToFit
          >
            {props.title}
          </Text>
          <Trailing>{props.trailing}</Trailing>
        </>
      );
    case 'task':
      if (props.onField)
        return (
          <>
            <HeaderIconButton
              testID={tid(props.screen, 'close')}
              icon="close"
              glyphSize={22}
              accessibilityLabel="Close"
              onPress={props.onClose ?? (() => router.back())}
              onField
            />
            <View className="min-w-0 flex-1">
              <Text
                variant="meta"
                className="text-on-field-2"
                numberOfLines={1}
              >
                {props.onField.overline}
              </Text>
              <Text
                variant="rowTitle"
                className="text-on-field"
                accessibilityRole="header"
                numberOfLines={1}
              >
                {props.title}
              </Text>
            </View>
            <Trailing>{props.trailing}</Trailing>
          </>
        );
    // falls through
    case 'pushed': {
      const back = props.kind === 'pushed';
      const onBand = props.kind === 'pushed' && props.onBand !== undefined;
      const titleColor = props.kind === 'pushed' && props.onBand === 'on-category' ? 'text-on-category' : 'text-foreground';
      const leave =
        (back ? props.onBack : props.onClose) ??
        (() => router.back());
      return (
        <>
          <HeaderIconButton
            testID={tid(props.screen, back ? 'back' : 'close')}
            icon={back ? 'chevron-left' : 'close'}
            glyphSize={22}
            accessibilityLabel={back ? 'Back' : 'Close'}
            onPress={leave}
            filled={onBand}
          />
          {props.kind === 'pushed' ? props.mark : null}
          <View className="min-w-0 flex-1">
            {props.kind === 'pushed' && props.titleTag ? (
              <View className="flex-row items-center gap-2">
                <Text
                  variant="cardTitle"
                  className={`shrink ${titleColor}`}
                  accessibilityRole="header"
                  numberOfLines={1}
                >
                  {props.title}
                </Text>
                {props.titleTag}
              </View>
            ) : (
              <Text
                variant="cardTitle"
                className={titleColor}
                accessibilityRole="header"
                numberOfLines={1}
              >
                {props.title}
              </Text>
            )}
            {props.subtitle ? (
              <Text
                variant="meta"
                className="text-muted"
                numberOfLines={1}
              >
                {props.subtitle}
              </Text>
            ) : null}
          </View>
          <Trailing>{props.trailing}</Trailing>
        </>
      );
    }
    case 'bare':
      return null;
  }
}
