import { useState } from 'react';
import { TextInput, View, type TextInputProps } from 'react-native';
import { Text } from '@/components/ui/text';

import { useThemeTokens } from '@/hooks/use-theme-tokens';
import type { TestId } from '@/lib/test-ids';

type FormFieldProps = Pick<
  TextInputProps,
  'autoCapitalize' | 'placeholder' | 'value' | 'onChangeText' | 'onBlur'
> & {
  testID: TestId;
  label: string;
  hint: string;
  containerClassName?: string;
};

export function FormField({
  testID,
  label,
  hint,
  containerClassName,
  onBlur,
  ...props
}: FormFieldProps) {
  const tokens = useThemeTokens();
  const [isFocused, setIsFocused] = useState(false);

  return (
    <View className={`mb-4 ${containerClassName ?? ''}`}>
      <Text className="mb-2 text-base font-display-semibold text-foreground">
        {label}
      </Text>
      <TextInput
        {...props}
        testID={testID}
        accessibilityLabel={label}
        placeholderTextColor={tokens.muted}
        className={`min-h-13 rounded-2xl bg-surface-2 px-4 py-3 text-base text-foreground ${isFocused ? 'border border-primary' : ''}`}
        onFocus={() => setIsFocused(true)}
        onBlur={(event) => {
          setIsFocused(false);
          onBlur?.(event);
        }}
      />
      <Text className="mt-2 text-xs leading-4 text-muted">{hint}</Text>
    </View>
  );
}
