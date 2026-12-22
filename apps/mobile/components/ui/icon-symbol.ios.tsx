import {
  SymbolView,
  SymbolViewProps,
  SymbolWeight,
} from 'expo-symbols';
import { StyleProp, ViewStyle } from 'react-native';

/** Broad because shared screens pass icon-symbol.tsx's Material names to this iOS file. */
export type IconSymbolName = string;

export function IconSymbol({
  name,
  size = 24,
  color,
  style,
  weight = 'regular',
}: {
  name: IconSymbolName | SymbolViewProps['name'];
  size?: number;
  color: string;
  style?: StyleProp<ViewStyle>;
  weight?: SymbolWeight;
}) {
  return (
    <SymbolView
      weight={weight}
      tintColor={color}
      resizeMode="scaleAspectFit"
      name={name as SymbolViewProps['name']}
      style={[
        {
          width: size,
          height: size,
        },
        style,
      ]}
    />
  );
}
