import { useState, type ReactNode } from 'react';
import { View } from 'react-native';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';

import { IconSymbol } from '@/components/ui/icon-symbol';
import { Press } from '@/components/ui/press';
import { Text } from '@/components/ui/text';
import { useThemeTokens } from '@/hooks/use-theme-tokens';
import type { TestId } from '@/lib/test-ids';
import { showToast } from '@/lib/toast/toast-store';

const SWAP = { entering: FadeIn.duration(180), exiting: FadeOut.duration(120) };

export function showFailure(error: unknown) {
  showToast({ text: error instanceof Error ? error.message : "Couldn't do that. Try again.", tone: 'removed' });
}

/** Runs one of a card's writes at a time. */
export function useCardAction() {
  const [busy, setBusy] = useState(false);
  return async (run: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    try {
      await run();
    } catch (error) {
      showFailure(error);
    } finally {
      setBusy(false);
    }
  };
}

type CardButtonProps = {
  testID: TestId;
  accessibilityLabel: string;
  label: string;
  primary?: boolean;
  size?: string;
  onPress: () => void;
};

export function CardButton({ testID, accessibilityLabel, label, primary = false, size = 'flex-1', onPress }: CardButtonProps) {
  return (
    <Press
      testID={testID}
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      pressedClassName={primary ? 'bg-primary-pressed' : undefined}
      radius={{ rest: 26, pressed: 16 }}
      className={`h-[52px] ${size} items-center justify-center ${primary ? 'bg-primary' : 'bg-sand'}`}
    >
      <Text className={`text-[15px] font-display-semibold ${primary ? 'text-primary-foreground' : 'text-foreground'}`}>
        {label}
      </Text>
    </Press>
  );
}

/** A draft's buttons, which give way to `done` and its Undo once the change is made. */
export function CardFoot({
  done,
  undo,
  children,
}: {
  done: string | null;
  undo: Pick<CardButtonProps, 'testID' | 'accessibilityLabel' | 'onPress'>;
  children: ReactNode;
}) {
  const tokens = useThemeTokens();
  return (
    <View className="h-[52px]">
      {done ? (
        <Animated.View
          key="done"
          {...SWAP}
          className="absolute inset-0 flex-row items-center gap-2"
        >
          <IconSymbol
            name="check"
            size={20}
            color={tokens.deepMint}
          />
          <Text
            variant="rowTitle"
            className="flex-1 text-foreground"
            numberOfLines={1}
          >
            {done}
          </Text>
          <CardButton
            {...undo}
            label="Undo"
            size="w-[120px]"
          />
        </Animated.View>
      ) : (
        <Animated.View
          key="draft"
          {...SWAP}
          className="absolute inset-0 flex-row gap-2"
        >
          {children}
        </Animated.View>
      )}
    </View>
  );
}
