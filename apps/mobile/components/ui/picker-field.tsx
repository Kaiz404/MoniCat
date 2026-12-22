import type { ReactNode } from 'react';
import { Keyboard, View } from 'react-native';

import { FieldBubble } from '@/components/ui/field-bubble';
import {
  IconSymbol,
  type IconSymbolName,
} from '@/components/ui/icon-symbol';
import { Press } from '@/components/ui/press';
import { FieldValue, fieldValueText, Text } from '@/components/ui/text';
import { useThemeTokens } from '@/hooks/use-theme-tokens';
import type { TestId } from '@/lib/test-ids';

type PickerFieldProps = {
  testID: TestId;
  label: string;
  value: string;
  spokenValue?: string;
  onPress: () => void;
  placeholder?: string;
  icon: IconSymbolName;
  leading?: ReactNode;
  className?: string;
  disabled?: boolean;
};

export function PickerField({
  testID,
  label,
  value,
  spokenValue,
  onPress,
  placeholder = 'Choose',
  icon,
  leading,
  className,
  disabled = false,
}: PickerFieldProps) {
  const empty = value.trim().length === 0;
  return (
    <FieldTile
      label={label}
      value={empty ? placeholder : value}
      muted={empty}
      leading={leading ?? <FieldGlyph name={icon} />}
      surface="sand"
      chevron="chevron-down"
      className={className}
      accessibilityLabel={`${label}, ${empty ? 'not chosen' : (spokenValue ?? value)}`}
      press={{
        testID,
        hint: 'Opens a picker',
        disabled,
        onPress: () => {
          Keyboard.dismiss();
          onPress();
        },
      }}
    />
  );
}

/** Label 16 + 1 + one value line 20: the bubble and the chevron centre on this band. */
const FIRST_LINES = 'h-[37px] justify-center';

const SURFACES = {
  sand: { fill: 'bg-sand', pressed: 'bg-hairline' },
  paper: { fill: 'bg-card', pressed: 'bg-sand-light' },
} as const;

/** Content sits at the top, so when one value wraps the tiles in its row grow together and keep their labels level. */
export function FieldTile({
  label,
  value,
  muted = false,
  leading,
  glyph,
  surface,
  chevron,
  className,
  accessibilityLabel,
  press,
}: {
  label: string;
  value: string;
  muted?: boolean;
  leading?: ReactNode;
  glyph?: ReactNode;
  surface: keyof typeof SURFACES;
  chevron?: 'chevron-down' | 'chevron-right';
  className?: string;
  accessibilityLabel: string;
  press?: { testID: TestId; onPress: () => void; hint?: string; disabled?: boolean };
}) {
  const tokens = useThemeTokens();
  const shell = `min-h-[60px] flex-row items-start gap-2.5 rounded-[22px] py-[11.5px] ${leading ? 'pl-2.5' : 'pl-3.5'} pr-2.5 ${SURFACES[surface].fill} ${className ?? ''}`;
  const body = (
    <>
      {leading ? <View className={FIRST_LINES}>{leading}</View> : null}
      <FieldText label={label} value={value} muted={muted} glyph={glyph} />
      {chevron ? (
        <View pointerEvents="none" className={FIRST_LINES}>
          <IconSymbol name={chevron} size={20} color={tokens.ink2} />
        </View>
      ) : null}
    </>
  );
  if (!press) {
    return (
      <View className={shell} accessibilityLabel={accessibilityLabel}>
        {body}
      </View>
    );
  }
  return (
    <Press
      testID={press.testID}
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={press.hint}
      accessibilityState={press.disabled === undefined ? undefined : { disabled: press.disabled }}
      disabled={press.disabled}
      radius={{ rest: 22, pressed: 16 }}
      pressedClassName={SURFACES[surface].pressed}
      className={shell}
      onPress={press.onPress}
    >
      {body}
    </Press>
  );
}

export function FieldGlyph({ name }: { name: IconSymbolName }) {
  const tokens = useThemeTokens();
  return (
    <FieldBubble color={tokens.card}>
      <IconSymbol
        name={name}
        size={17}
        color={tokens.foreground}
      />
    </FieldBubble>
  );
}

export function FieldText({
  label,
  value,
  muted = false,
  glyph,
}: {
  label: string;
  value: string;
  muted?: boolean;
  glyph?: ReactNode;
}) {
  return (
    <View className="min-w-0 flex-1 gap-px">
      <Text
        className="text-[12px] leading-[16px] text-ink-2"
        numberOfLines={1}
      >
        {label}
      </Text>
      <View className="flex-row items-center gap-1.5">
        {glyph}
        <FieldValue
          className={`min-w-0 flex-1 ${fieldValueText} ${muted ? 'text-muted' : 'text-foreground'}`}
        >
          {value}
        </FieldValue>
      </View>
    </View>
  );
}
