import { useEffect, useState } from 'react';
import { Keyboard, View } from 'react-native';
import { usePathname } from 'expo-router';
import type { GuideScreen } from '@repo/core';
import type { BottomTabBarProps } from 'expo-router/js-tabs';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { openCaptureChooser } from '@/components/nav/capture-chooser';
import { useTabBarTakeover } from '@/components/nav/tab-bar-takeover';
import { GuideGlow } from '@/components/onboarding/guide-glow';
import { GUIDE_BAR_SPACE } from '@/lib/onboarding/guide-bar';
import { useGuideBar } from '@/components/onboarding/use-guide';
import {
  RING_SIZE,
  PlusButton,
  TAB_BAR_HEIGHT,
  TAB_BAR_REACH,
  tabBarBottom,
} from '@/components/nav/plus-button';
import {
  IconSymbol,
  type IconSymbolName,
} from '@/components/ui/icon-symbol';
import { Press } from '@/components/ui/press';
import { Text } from '@/components/ui/text';
import { useThemeTokens } from '@/hooks/use-theme-tokens';
import { tid } from '@/lib/test-ids';

export const TABS = [
  { name: 'index', title: 'Home', icon: 'home' },
  { name: 'activity', title: 'Activity', icon: 'receipt-text' },
  { name: 'budget', title: 'Budget', icon: 'chart-box' },
  { name: 'debts', title: 'Debts', icon: 'handshake-outline' },
] as const satisfies readonly {
  name: string;
  title: string;
  icon: IconSymbolName;
}[];

type TabName = (typeof TABS)[number]['name'];

const GUIDE_SCREEN_OF_TAB = {
  index: 'home',
  activity: 'activity',
  budget: 'budget',
  debts: 'debts',
} as const satisfies Record<TabName, GuideScreen>;

const GUIDE_SCREEN_OF_PATH: Record<string, GuideScreen> = {
  '/': 'home',
  '/activity': 'activity',
  '/budget': 'budget',
  '/debts': 'debts',
};

const PLUS_CELL = 2;
/** A share of the bar, so a cell's content cannot change its width. */
const CELL_WIDTH = '20%';

export function useKeyboardUp() {
  const [up, setUp] = useState(Keyboard.isVisible());
  useEffect(() => {
    const show = Keyboard.addListener('keyboardDidShow', () =>
      setUp(true),
    );
    const hide = Keyboard.addListener('keyboardDidHide', () =>
      setUp(false),
    );
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  return up;
}

export function useTabBarClearance() {
  const insets = useSafeAreaInsets();
  const screen = GUIDE_SCREEN_OF_PATH[usePathname()];
  const bar = useGuideBar(screen ?? 'wallet');
  const takeover = useTabBarTakeover();
  const room = screen && bar && !takeover ? GUIDE_BAR_SPACE : 0;
  return tabBarBottom(insets.bottom) + TAB_BAR_REACH + 8 + room;
}

/**
 * The row reaches up to the ring because Android drops touches outside a parent's bounds, and so
 * TalkBack reads the + third.
 */
export function TabBar({ state, emitter, navigateToTab, waiting = 0 }: BottomTabBarProps & { waiting?: number }) {
  const insets = useSafeAreaInsets();
  const tokens = useThemeTokens();
  const keyboardUp = useKeyboardUp();
  const takeover = useTabBarTakeover();
  const bottom = tabBarBottom(insets.bottom);
  const guideScreen =
    GUIDE_SCREEN_OF_TAB[state.routes[state.index]?.name as TabName] ?? 'home';

  if (keyboardUp) return null;

  const cells = state.routes.map((route, index) => {
    const tab = TABS.find((t) => t.name === route.name);
    if (!tab) return null;
    const focused = state.index === index;
    const color = focused ? tokens.onTabBar : tokens.inactive;
    // Home holds the Review block, so its tab says what the app icon's badge is about.
    const count = tab.name === 'index' ? waiting : 0;
    return (
      <View
        key={route.key}
        className="justify-center"
        style={{ width: CELL_WIDTH, height: TAB_BAR_HEIGHT }}
      >
        <Press
          testID={tid('nav', 'tab', route.name)}
          accessibilityRole="tab"
          accessibilityLabel={count ? `${tab.title}, ${count} to review` : tab.title}
          accessibilityState={{ selected: focused }}
          pressedScale={0.94}
          pressedClassName="bg-on-tab-bar/12"
          className="h-14 items-center justify-center gap-0.5 rounded-full"
          onPress={() => {
            const event = emitter.emit({
              type: 'tabPress',
              target: route.key,
              canPreventDefault: true,
            });
            if (!focused && !event.defaultPrevented) {
              navigateToTab(route.key);
            }
          }}
        >
          <View>
            <IconSymbol
              name={tab.icon}
              size={24}
              color={color}
            />
            {count ? (
              <View
                testID={tid('nav', 'waiting')}
                className="absolute -top-1 left-4 h-[18px] min-w-[18px] items-center justify-center rounded-full bg-block-lilac px-1"
              >
                <Text className="text-[11px] leading-[14px] font-display-bold text-on-pastel">
                  {count > 99 ? '99+' : count}
                </Text>
              </View>
            ) : null}
          </View>
          <Text
            className="text-[11px] leading-[14px] font-display-semibold"
            style={{ color }}
          >
            {tab.title}
          </Text>
        </Press>
      </View>
    );
  });
  cells.splice(
    PLUS_CELL,
    0,
    <View
      key="plus"
      className="items-center self-start"
      style={{ width: CELL_WIDTH }}
    >
      <GuideGlow
        screen={guideScreen}
        target="nav.plus"
        radius={RING_SIZE / 2}
      >
        <PlusButton
          testID={tid('nav', 'plus')}
          open={false}
          onPress={() => void openCaptureChooser()}
        />
      </GuideGlow>
    </View>,
  );

  return (
    <View
      pointerEvents="box-none"
      className="absolute inset-x-3"
      style={{ bottom, height: TAB_BAR_REACH }}
    >
      <View
        className="absolute inset-x-0 bottom-0 rounded-full bg-tab-bar"
        style={{
          height: TAB_BAR_HEIGHT,
          boxShadow: '0 12px 32px rgba(23,24,26,0.18)',
        }}
      />
      {takeover ? (
        <Animated.View
          key="takeover"
          entering={FadeIn.duration(180)}
          exiting={FadeOut.duration(120)}
          className="absolute inset-x-0 bottom-0 flex-row items-center"
          style={{ height: TAB_BAR_HEIGHT }}
        >
          {takeover}
        </Animated.View>
      ) : (
        <Animated.View
          key="tabs"
          entering={FadeIn.duration(180)}
          exiting={FadeOut.duration(120)}
          pointerEvents="box-none"
          className="flex-1 flex-row items-end"
        >
          {cells}
        </Animated.View>
      )}
    </View>
  );
}
