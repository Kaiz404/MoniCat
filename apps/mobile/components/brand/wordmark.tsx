import { View } from 'react-native';

import { WORDMARK } from '@/components/brand/mascot-art.generated';
import { Text } from '@/components/ui/text';

type WordmarkProps = {
  /** Font size; the line box is the same height. */
  size: number;
  color: string;
  dotColor: string;
};

/** Left to right on a right-to-left phone too. The cat never goes inside it. */
export function Wordmark({ size, color, dotColor }: WordmarkProps) {
  const style = {
    color,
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
        mon
      </Text>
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
            backgroundColor: dotColor,
          }}
        />
      </View>
      <Text
        className="font-display-bold"
        style={style}
      >
        cat
      </Text>
    </View>
  );
}
