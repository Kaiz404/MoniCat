import { bubbleGlyph, duotoneOnColour, duotonePlainOpacity, duotoneViewBox, iconNames } from '@repo/design';
import { memo } from 'react';
import Svg, { Path } from 'react-native-svg';

import { IconSymbol, type IconSymbolName } from '@/components/ui/icon-symbol';
import { useThemeTokens } from '@/hooks/use-theme-tokens';
import { glyphOn, isDarkGlyph } from '@/lib/theme/glyph-on';

type CategoryIconProps = {
  icon: string | null | undefined;
  on: string | null;
  size?: number;
  color?: string;
  /** Wallet and control icon names overlap the category catalogue, so these draw in MDI. */
  mdi?: boolean;
};

const interfaceIcons: ReadonlySet<string> = new Set(iconNames);
const isInterfaceIcon = (name: string) => interfaceIcons.has(name);

/** Phosphor Duotone, looked up by the MDI name the row stores. */
export const CategoryIcon = memo(function CategoryIcon({ icon, on, size = 20, color, mdi = false }: CategoryIconProps) {
  const tokens = useThemeTokens();
  const line = color ?? (on ? glyphOn(on) : tokens.foreground);
  if (mdi)
    return (
      <IconSymbol
        color={line}
        name={(icon || 'shape-outline') as IconSymbolName}
        size={size}
      />
    );
  const drawn = bubbleGlyph(icon, isInterfaceIcon);
  if (drawn.set === 'interface')
    return (
      <IconSymbol
        color={line}
        name={drawn.name as IconSymbolName}
        size={size}
      />
    );
  const paper = on !== null && isDarkGlyph(line);
  return (
    <Svg
      width={size}
      height={size}
      viewBox={`0 0 ${duotoneViewBox} ${duotoneViewBox}`}
    >
      <Path
        d={drawn.glyph.tone}
        fill={paper ? duotoneOnColour.fill : line}
        fillOpacity={paper ? duotoneOnColour.opacity : duotonePlainOpacity}
      />
      <Path
        d={drawn.glyph.line}
        fill={line}
      />
    </Svg>
  );
});
