import { Feather } from '@react-native-vector-icons/feather';
import { FontAwesome6 } from '@react-native-vector-icons/fontawesome6';
import { Ionicons } from '@react-native-vector-icons/ionicons';
import { MaterialDesignIcons } from '@react-native-vector-icons/material-design-icons';
import type { ComponentProps, ComponentType } from 'react';
import type { ColorValue, StyleProp, TextStyle } from 'react-native';

type IoniconName = ComponentProps<typeof Ionicons>['name'];
type FeatherIconName = ComponentProps<typeof Feather>['name'];
type FontAwesomeIconName = ComponentProps<
  typeof FontAwesome6
>['name'];
type MaterialDesignIconName = ComponentProps<
  typeof MaterialDesignIcons
>['name'];

export type IconSymbolFamily =
  | 'ionicons'
  | 'feather'
  | 'font-awesome-6'
  | 'material-design';

export type IconSymbolName =
  | IoniconName
  | FeatherIconName
  | FontAwesomeIconName
  | MaterialDesignIconName;

type SharedIconSymbolProps = {
  size?: number;
  color: ColorValue;
  style?: StyleProp<TextStyle>;
  fontAwesomeStyle?: 'regular' | 'solid' | 'brand';
};

type IconSymbolProps = SharedIconSymbolProps & {
  name: IconSymbolName;
  family?: IconSymbolFamily;
};

/** A glyph is a decoration: a Press's label holds its words only, so TalkBack never reads the icon font's character. */
const HIDDEN = {
  accessible: false,
  accessibilityElementsHidden: true,
  importantForAccessibility: 'no-hide-descendants',
} as const;

const FontAwesomeIcon = FontAwesome6 as ComponentType<{
  name: FontAwesomeIconName;
  size: number;
  color: ColorValue;
  style?: StyleProp<TextStyle>;
  accessible?: boolean;
  accessibilityElementsHidden?: boolean;
  importantForAccessibility?: 'no-hide-descendants';
  iconStyle?: 'regular' | 'solid' | 'brand';
}>;

export function IconSymbol({
  name,
  family = 'material-design',
  size = 24,
  color,
  style,
  fontAwesomeStyle,
}: IconSymbolProps) {
  switch (family) {
    case 'ionicons':
      return (
        <Ionicons
          color={color}
          size={size}
          name={name as IoniconName}
          style={style}
          {...HIDDEN}
        />
      );
    case 'feather':
      return (
        <Feather
          color={color}
          size={size}
          name={name as FeatherIconName}
          style={style}
          {...HIDDEN}
        />
      );
    case 'font-awesome-6':
      return (
        <FontAwesomeIcon
          color={color}
          size={size}
          name={name as FontAwesomeIconName}
          style={style}
          iconStyle={fontAwesomeStyle}
          {...HIDDEN}
        />
      );
    default:
      return (
        <MaterialDesignIcons
          color={color}
          size={size}
          name={name as MaterialDesignIconName}
          style={style}
          {...HIDDEN}
        />
      );
  }
}
