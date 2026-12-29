import { Press } from '@/components/ui/press';
import { Text } from '@/components/ui/text';
import type { TestId } from '@/lib/test-ids';

type ChipProps = {
  testID: TestId;
  label: string;
  onPress: () => void;
  selected?: boolean;
};

export function Chip({ testID, label, onPress, selected = false }: ChipProps) {
  return (
    <Press
      testID={testID}
      onPress={onPress}
      hitSlop={4}
      accessibilityLabel={label}
      accessibilityState={{ selected }}
      radius={{ rest: 18, pressed: 16 }}
      pressedClassName={
        selected ? 'bg-primary-pressed' : 'bg-hairline'
      }
      className={`h-9 flex-row items-center gap-1.5 self-start px-3.5 ${selected ? 'bg-primary' : 'bg-sand'}`}
    >
      <Text
        className={`text-[14px] leading-[19px] font-display-semibold ${selected ? 'text-primary-foreground' : 'text-foreground'}`}
        numberOfLines={1}
      >
        {label}
      </Text>
    </Press>
  );
}
