import { MaterialDesignIcons } from '@react-native-vector-icons/material-design-icons';
import type { ComponentProps } from 'react';
import type { ColorValue, StyleProp, TextStyle } from 'react-native';

export type IconSymbolName = ComponentProps<typeof MaterialDesignIcons>['name'];

/** A glyph is a decoration: a Press's label holds its words only, so TalkBack never reads the icon font's character. */
export function IconSymbol({
  name,
  size = 24,
  color,
  style,
}: {
  name: IconSymbolName;
  size?: number;
  color: ColorValue;
  style?: StyleProp<TextStyle>;
}) {
  return (
    <MaterialDesignIcons
      color={color}
      size={size}
      name={name}
      style={style}
      accessible={false}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    />
  );
}
