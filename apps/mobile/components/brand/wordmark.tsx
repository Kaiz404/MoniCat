import { View } from 'react-native';
import { useUniwind } from 'uniwind';

import {
  BRAND_COLORS,
  WORDMARK,
} from '@/components/brand/mascot-art.generated';
import { Text } from '@/components/ui/text';
import { useThemeTokens } from '@/hooks/use-theme-tokens';

type WordmarkProps = {
  /** Font size; the line box is the same height. */
  size: number;
  dot?: boolean;
  color?: string;
  dotColor?: string;
};

/** Left to right on a right-to-left phone too. The cat never goes inside it. */
export function Wordmark({
  size,
  dot = true,
  color,
  dotColor,
}: WordmarkProps) {
  const dark = useUniwind().theme === 'dark';
  const tokens = useThemeTokens();
  const style = {
    color: color ?? tokens.foreground,
    fontSize: size,
    lineHeight: size,
    letterSpacing: size * WORDMARK.tracking,
  };
  const d = size * WORDMARK.dot;

  return (
    <View
      className="flex-row"
      style={{ direction: 'ltr' }}
      accessible
      accessibilityRole="text"
      accessibilityLabel="MoniCat"
    >
      <Text
        className="font-display-bold"
        style={style}
      >
        {dot ? 'mon' : 'monicat'}
      </Text>
      {dot ? (
        <>
          <View>
            <Text
              className="font-display-bold"
              style={style}
            >
              ı
            </Text>
            <View
              style={{
                position: 'absolute',
                left: '50%',
                top: size * WORDMARK.dotTop,
                width: d,
                height: d,
                marginLeft: -d / 2,
                borderRadius: d / 2,
                backgroundColor:
                  dotColor ??
                  (dark
                    ? BRAND_COLORS.mintKey
                    : BRAND_COLORS.deepMint),
              }}
            />
          </View>
          <Text
            className="font-display-bold"
            style={style}
          >
            cat
          </Text>
        </>
      ) : null}
    </View>
  );
}
