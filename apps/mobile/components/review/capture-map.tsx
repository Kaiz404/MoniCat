import { View } from 'react-native';
import MapView, { PROVIDER_GOOGLE } from 'react-native-maps';
import { useUniwind } from 'uniwind';
import { mapStyles } from '@repo/design';

import { PinBubble } from '@/components/map/place-pins';
import type { ChipLook } from '@/components/review/picker-chip';
import { IconSymbol } from '@/components/ui/icon-symbol';
import { useThemeTokens } from '@/hooks/use-theme-tokens';
import type { CapturePlace } from '@/lib/proposals/capture-place';
import { tid } from '@/lib/test-ids';
import { resolveTransactionIcon } from '@/lib/transactions/icon';

const DELTA = 0.006;
const BUBBLE = 30;
const DOT = 12;
const DOT_GAP = 6;
/** From the pin's top to the middle of its dot, which sits on the map's centre. */
const PIN_TO_DOT = BUBBLE + DOT_GAP + DOT / 2;

/**
 * A Google map of where the capture happened, pinned in the category's look. Two fingers zoom it
 * about the pin; it never scrolls, so one finger still swipes the card.
 */
export function CaptureMap({
  place,
  category,
  height,
}: {
  place: CapturePlace;
  category: ChipLook | null;
  height: number;
}) {
  const tokens = useThemeTokens();
  const dark = useUniwind().theme === 'dark';
  return (
    <View
      testID={tid('review', 'map')}
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
      className="overflow-hidden rounded-field bg-sand"
      style={{ height }}
    >
      <MapView
        provider={PROVIDER_GOOGLE}
        style={{ flex: 1 }}
        customMapStyle={dark ? mapStyles.dark : mapStyles.light}
        initialRegion={{
          latitude: place.latitude,
          longitude: place.longitude,
          latitudeDelta: DELTA,
          longitudeDelta: DELTA,
        }}
        scrollEnabled={false}
        zoomEnabled
        zoomControlEnabled={false}
        scrollDuringRotateOrZoomEnabled={false}
        minZoomLevel={10}
        rotateEnabled={false}
        pitchEnabled={false}
        toolbarEnabled={false}
      />
      <View
        pointerEvents="none"
        className="absolute left-0 right-0 items-center"
        style={{ top: height / 2 - PIN_TO_DOT, gap: DOT_GAP }}
      >
        {category ? (
          <View className="rounded-full bg-primary p-[3px]">
            <PinBubble
              look={{
                ...category,
                icon: resolveTransactionIcon(
                  category.icon,
                  'expense',
                ),
              }}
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
    </View>
  );
}
