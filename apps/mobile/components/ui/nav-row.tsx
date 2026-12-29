import { IconBubble } from '@/components/ui/icon-bubble';
import { IconSymbol, type IconSymbolName } from '@/components/ui/icon-symbol';
import { Press } from '@/components/ui/press';
import { Text, useNameLines } from '@/components/ui/text';
import { useThemeTokens } from '@/hooks/use-theme-tokens';
import type { TestId } from '@/lib/test-ids';

type NavRowProps = {
  testID: TestId;
  title: string;
  onPress: () => void;
  icon?: IconSymbolName;
  value?: string;
  action?: string;
};

export function NavRow({
  testID,
  title,
  onPress,
  icon,
  value,
  action,
}: NavRowProps) {
  const tokens = useThemeTokens();
  const titleLines = useNameLines();
  return (
    <Press
      testID={testID}
      onPress={onPress}
      accessibilityLabel={value ? `${title}, ${value}` : title}
      accessibilityHint={action}
      className="min-h-[66px] flex-row items-center gap-3.5 py-3 pl-[18px] pr-3"
    >
      {icon ? <IconBubble name={icon} /> : null}
      <Text
        variant="rowTitle"
        className="min-w-0 flex-1 text-foreground"
        numberOfLines={titleLines}
      >
        {title}
      </Text>
      {value ? (
        <Text
          variant="body"
          className="text-ink-2"
          numberOfLines={1}
        >
          {value}
        </Text>
      ) : null}
      {action ? null : (
        <IconSymbol
          name="chevron-right"
          size={20}
          color={tokens.muted}
        />
      )}
    </Press>
  );
}
