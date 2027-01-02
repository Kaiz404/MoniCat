import { useState } from 'react';
import { View } from 'react-native';
import MapView, { PROVIDER_GOOGLE } from 'react-native-maps';
import Animated, { FadeIn } from 'react-native-reanimated';
import { useUniwind } from 'uniwind';
import { mapStyles } from '@repo/design';

import { mapsAvailable } from '@/components/map/maps-available';
import { PinBubble } from '@/components/map/place-pins';
import type { ChipLook } from '@/components/review/picker-chip';
import { IconSymbol } from '@/components/ui/icon-symbol';
import { Press } from '@/components/ui/press';
import { Text } from '@/components/ui/text';
import { useThemeTokens } from '@/hooks/use-theme-tokens';
import type { CapturePlace } from '@/lib/proposals/capture-place';
import { MAP_DELTA, MAP_PIN_MIN } from '@/lib/proposals/review-card-state';
import { tid } from '@/lib/test-ids';
import { resolveTransactionIcon } from '@/lib/transactions/icon';

const BUBBLE = 30;
const DOT = 12;
const DOT_GAP = 6;

/** The bubble closes up to its dot on a short map, and only the dot shows on the shortest. */
function pinOf(height: number) {
  const bubble = height >= MAP_PIN_MIN;
  const gap = bubble ? Math.min(DOT_GAP, height / 2 - BUBBLE - DOT / 2) : 0;
  return { bubble, gap, toDot: (bubble ? BUBBLE + gap : 0) + DOT / 2 };
}

function Pin({ category, bubble, gap }: { category: ChipLook | null; bubble: boolean; gap: number }) {
  const tokens = useThemeTokens();
  return (
    <View
      className="items-center"
      style={{ gap }}
    >
      {!bubble ? null : category ? (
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

export function CaptureMap({
  place,
  category,
  height,
  onPress,
  onRemove,
}: {
  place: CapturePlace;
  category: ChipLook | null;
  height: number;
  /** Null on the card underneath, which takes no touches. */
  onPress: (() => void) | null;
  onRemove: (() => void) | null;
}) {
  const tokens = useThemeTokens();
  const dark = useUniwind().theme === 'dark';
  const [hasMap] = useState(mapsAvailable);
  const { latitude, longitude } = place;
  const pin = pinOf(height);
  return (
    <View
      className="bg-sand"
      style={{ height }}
    >
      <Press
        testID={tid('review', 'map')}
        onPress={onPress ?? undefined}
        disabled={!onPress}
        accessibilityLabel={`Map of ${place.line}. Change place`}
        pressedScale={1}
        radius={{ rest: 0, pressed: 0 }}
        className="flex-1"
      >
        <View
          pointerEvents="none"
          className="flex-1"
        >
          {hasMap ? (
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
          ) : null}
          <View
            className="absolute left-0 right-0 items-center"
            style={{ top: height / 2 - pin.toDot }}
          >
            <Pin
              category={category}
              bubble={pin.bubble}
              gap={pin.gap}
            />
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
      <Press
        testID={tid('review', 'remove-place')}
        onPress={onRemove ?? undefined}
        disabled={!onRemove}
        accessibilityLabel={`Remove ${place.line}`}
        hitSlop={4}
        pressedClassName="bg-hairline"
        className="absolute bottom-2.5 right-[54px] h-9 w-9 items-center justify-center rounded-full bg-card"
      >
        <IconSymbol
          name="map-marker-off-outline"
          size={20}
          color={tokens.foreground}
        />
      </Press>
    </View>
  );
}

/** Words over the button once the header is this tall, else the two in one row. */
const STACKED_MIN = 112;

/** Stands where the map would, at the map's height, so a card with no place keeps its shape. */
export function NoLocation({
  removed,
  height,
  onAdd,
}: {
  removed: boolean;
  height: number;
  /** Null on the card underneath, which takes no touches. */
  onAdd: (() => void) | null;
}) {
  const tokens = useThemeTokens();
  const words = removed ? 'No location' : 'No location captured';
  const stacked = height >= STACKED_MIN;
  return (
    <Animated.View entering={FadeIn.duration(180)}>
      <Press
        testID={tid('review', 'add-place')}
        onPress={onAdd ?? undefined}
        disabled={!onAdd}
        accessibilityLabel={`${words}. Add place`}
        pressedScale={1}
        radius={{ rest: 0, pressed: 0 }}
        pressedClassName="bg-hairline"
        className={`items-center bg-sand px-[18px] ${stacked ? 'justify-center gap-3' : 'flex-row justify-between gap-2.5'}`}
        style={{ height }}
      >
        <View className="min-w-0 shrink flex-row items-center gap-1.5">
          <IconSymbol
            name="map-marker-off-outline"
            size={18}
            color={tokens.ink2}
          />
          <Text
            className="min-w-0 shrink text-[14px] leading-[19px] text-ink-2"
            numberOfLines={1}
          >
            {words}
          </Text>
        </View>
        <View className="h-9 flex-row items-center gap-1.5 rounded-full bg-card pl-3 pr-3.5">
          <IconSymbol
            name="plus"
            size={18}
            color={tokens.foreground}
          />
          <Text
            className="text-[14px] leading-[19px] font-display-semibold text-foreground"
            numberOfLines={1}
          >
            Add place
          </Text>
        </View>
      </Press>
    </Animated.View>
  );
}
