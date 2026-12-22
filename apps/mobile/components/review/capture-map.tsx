import { View } from 'react-native';
import MapView, { PROVIDER_GOOGLE } from 'react-native-maps';
import { useUniwind } from 'uniwind';
import { mapStyles } from '@repo/design';

import { PinBubble } from '@/components/map/place-pins';
import type { ChipLook } from '@/components/review/picker-chip';
import { IconSymbol } from '@/components/ui/icon-symbol';
import { Press } from '@/components/ui/press';
import { useThemeTokens } from '@/hooks/use-theme-tokens';
import type { CapturePlace } from '@/lib/proposals/capture-place';
import { MAP_DELTA } from '@/lib/proposals/review-card-state';
import { tid } from '@/lib/test-ids';
import { resolveTransactionIcon } from '@/lib/transactions/icon';

const BUBBLE = 30;
const DOT = 12;
const DOT_GAP = 6;
/** From the pin's top to the middle of its dot, which sits on the map's centre. */
const PIN_TO_DOT = BUBBLE + DOT_GAP + DOT / 2;

function Pin({ category }: { category: ChipLook | null }) {
  const tokens = useThemeTokens();
  return (
    <View
      className="items-center"
      style={{ gap: DOT_GAP }}
    >
      {category ? (
        <View className="rounded-full bg-primary p-[3px]">
          <PinBubble
            look={{ ...category, icon: resolveTransactionIcon(category.icon, 'expense') }}
            size={BUBBLE - 6}
            glyph={14}
          />
        </View>
      ) : (
        <View
          className="items-center justify-center rounded-full bg-primary"
          style={{ width: BUBBLE, height: BUBBLE }}
        >
          <IconSymbol
            name="map-marker"
            size={18}
            color={tokens.primaryForeground}
          />
        </View>
      )}
      <View
        className="rounded-full border-2 border-card bg-primary"
        style={{ width: DOT, height: DOT }}
      />
    </View>
  );
}

/**
 * The `RV-C` band: a still Google map of where the capture happened across the card's top edge,
 * pinned in the category's look. Tapping it opens the place sheet, where the map pans and zooms.
 */
export function CaptureMap({
  place,
  category,
  height,
  onPress,
}: {
  place: CapturePlace;
  category: ChipLook | null;
  height: number;
  /** Null on the card underneath, which takes no touches. */
  onPress: (() => void) | null;
}) {
  const tokens = useThemeTokens();
  const dark = useUniwind().theme === 'dark';
  const { latitude, longitude } = place;
  return (
    <Press
      testID={tid('review', 'map')}
      onPress={onPress ?? undefined}
      disabled={!onPress}
      accessibilityLabel={`Map of ${place.line}. Change place`}
      pressedScale={1}
      radius={{ rest: 0, pressed: 0 }}
      className="bg-sand"
      style={{ height }}
    >
      <View
        pointerEvents="none"
        className="flex-1"
      >
        <MapView
          key={`${latitude},${longitude}`}
          provider={PROVIDER_GOOGLE}
          liteMode
          style={{ flex: 1 }}
          customMapStyle={dark ? mapStyles.dark : mapStyles.light}
          initialRegion={{ latitude, longitude, latitudeDelta: MAP_DELTA, longitudeDelta: MAP_DELTA }}
          scrollEnabled={false}
          zoomEnabled={false}
          rotateEnabled={false}
          pitchEnabled={false}
          toolbarEnabled={false}
        />
        <View
          className="absolute left-0 right-0 items-center"
          style={{ top: height / 2 - PIN_TO_DOT }}
        >
          <Pin category={category} />
        </View>
        <View className="absolute bottom-2.5 right-2.5 h-9 w-9 items-center justify-center rounded-full bg-card">
          <IconSymbol
            name="map-search-outline"
            size={20}
            color={tokens.foreground}
          />
        </View>
      </View>
    </Press>
  );
}
