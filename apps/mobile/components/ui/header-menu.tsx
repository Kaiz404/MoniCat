import { useState } from 'react';
import { Modal, Pressable } from 'react-native';
import Animated, { FadeInUp, FadeOut } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { HeaderIconButton } from '@/components/ui/header-icon-button';
import { MENU_SHADOW, MenuRow, MenuRows, type MenuItem } from '@/components/ui/menu-rows';
import { springs } from '@repo/design';
import { tid, type Screen } from '@/lib/test-ids';

const RISE = FadeInUp.springify()
  .stiffness(springs.sheet.stiffness)
  .damping(springs.sheet.damping)
  .mass(springs.sheet.mass)
  .withInitialValues({ opacity: 0, transform: [{ translateY: 8 }] });

export function HeaderMenu<A extends string>({
  screen,
  accessibilityLabel,
  items,
  onAction,
  filled,
}: {
  screen: Screen;
  accessibilityLabel: string;
  items: readonly MenuItem<A>[];
  onAction: (action: A) => void;
  filled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const insets = useSafeAreaInsets();
  const run = (action: A) => {
    setOpen(false);
    onAction(action);
  };
  return (
    <>
      <HeaderIconButton
        testID={tid(screen, 'more')}
        icon="dots-horizontal"
        accessibilityLabel={accessibilityLabel}
        onPress={() => setOpen(true)}
        filled={filled}
      />
      <Modal
        visible={open}
        transparent
        animationType="none"
        statusBarTranslucent
        navigationBarTranslucent
        onRequestClose={() => setOpen(false)}
      >
        <Pressable
          testID={tid(screen, 'menu', 'close')}
          accessibilityLabel="Close menu"
          className="absolute inset-0"
          onPress={() => setOpen(false)}
        />
        <Animated.View
          entering={RISE}
          exiting={FadeOut.duration(120)}
          accessibilityRole="menu"
          className="absolute right-5 w-[220px] rounded-tile bg-card"
          style={[{ top: insets.top + 52 }, MENU_SHADOW]}
        >
          <MenuRows>
            {items.map((item) => (
              <MenuRow
                key={item.action}
                testID={tid(screen, 'menu', item.action)}
                item={item}
                onPress={() => run(item.action)}
              />
            ))}
          </MenuRows>
        </Animated.View>
      </Modal>
    </>
  );
}
