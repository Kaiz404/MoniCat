import { useEffect, useRef, useState } from 'react';
import { View, type LayoutChangeEvent } from 'react-native';
import MapView, { Marker, PROVIDER_GOOGLE, type Region } from 'react-native-maps';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';
import { useUniwind } from 'uniwind';
import { mapStyles } from '@repo/design';

import { PinBubble } from '@/components/map/place-pins';
import type { ChipLook } from '@/components/review/picker-chip';
import { IconSymbol } from '@/components/ui/icon-symbol';
import { Press } from '@/components/ui/press';
import { useThemeTokens } from '@/hooks/use-theme-tokens';
import type { CapturePlace } from '@/lib/proposals/capture-place';
import { MAP_DELTA, movedAway, type CardRect } from '@/lib/proposals/review-card-state';
import { tid } from '@/lib/test-ids';
import { resolveTransactionIcon } from '@/lib/transactions/icon';

const BUBBLE = 30;
const DOT = 12;
const DOT_GAP = 6;
const PIN_HEIGHT = BUBBLE + DOT_GAP + DOT;
/** The pin's dot, not its bubble, sits on the spot. */
const PIN_ANCHOR = { x: 0.5, y: (BUBBLE + DOT_GAP + DOT / 2) / PIN_HEIGHT };
const RECENTRE_MS = 300;
const FADE_MS = 180;

function regionAt(spot: { latitude: number; longitude: number }): Region {
  return { latitude: spot.latitude, longitude: spot.longitude, latitudeDelta: MAP_DELTA, longitudeDelta: MAP_DELTA };
}

function Pin({ category }: { category: ChipLook | null }) {
  const tokens = useThemeTokens();
  return (
    <View
      className="items-center"
      style={{ height: PIN_HEIGHT, gap: DOT_GAP }}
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
 * Android draws a custom marker as a bitmap: it tracks view changes only while the pin first lays
 * out, and remounts (by key) when the category's look changes.
 */
function PinMarker({ spot, category }: { spot: { latitude: number; longitude: number }; category: ChipLook | null }) {
  const [tracking, setTracking] = useState(true);
  useEffect(() => {
    const timer = setTimeout(() => setTracking(false), 600);
    return () => clearTimeout(timer);
  }, []);
  return (
    <Marker
      coordinate={spot}
      anchor={PIN_ANCHOR}
      tracksViewChanges={tracking}
    >
      <Pin category={category} />
    </Marker>
  );
}

/**
 * A Google map of where the capture happened, pinned in the category's look. On the top card one
 * finger pans it and two zoom it; once it moves off the pin, a button brings it back.
 */
export function CaptureMap({
  place,
  category,
  height,
  interactive,
  onRect,
}: {
  place: CapturePlace;
  category: ChipLook | null;
  height: number;
  /** Off on the card underneath, which takes no touches. */
  interactive: boolean;
  /** Where the map sits on the card, so a drag that starts on it is the map's and not the deck's. */
  onRect?: (rect: CardRect | null) => void;
}) {
  const tokens = useThemeTokens();
  const dark = useUniwind().theme === 'dark';
  const mapRef = useRef<MapView>(null);
  const [away, setAway] = useState(false);
  const { latitude, longitude } = place;
  const shown = useRef({ latitude, longitude });

  useEffect(() => {
    if (shown.current.latitude === latitude && shown.current.longitude === longitude) return;
    shown.current = { latitude, longitude };
    mapRef.current?.animateToRegion(regionAt({ latitude, longitude }), RECENTRE_MS);
  }, [latitude, longitude]);

  useEffect(() => () => onRect?.(null), [onRect]);

  const onLayout = (event: LayoutChangeEvent) => {
    const { x, y, width, height: h } = event.nativeEvent.layout;
    onRect?.({ x, y, width, height: h });
  };

  const categoryKey = category ? `${category.icon}:${category.color}` : 'none';
  return (
    <View
      testID={tid('review', 'map')}
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
      className="overflow-hidden rounded-field bg-sand"
      style={{ height }}
      onLayout={onLayout}
    >
      <MapView
        ref={mapRef}
        provider={PROVIDER_GOOGLE}
        style={{ flex: 1 }}
        customMapStyle={dark ? mapStyles.dark : mapStyles.light}
        initialRegion={regionAt(place)}
        scrollEnabled={interactive}
        zoomEnabled={interactive}
        zoomControlEnabled={false}
        scrollDuringRotateOrZoomEnabled={interactive}
        minZoomLevel={10}
        rotateEnabled={false}
        pitchEnabled={false}
        toolbarEnabled={false}
        moveOnMarkerPress={false}
        onRegionChangeComplete={(region) => setAway(movedAway(region, shown.current))}
      >
        <PinMarker
          key={categoryKey}
          spot={{ latitude, longitude }}
          category={category}
        />
      </MapView>
      {away && interactive ? (
        <Animated.View
          entering={FadeIn.duration(FADE_MS)}
          exiting={FadeOut.duration(FADE_MS)}
          className="absolute bottom-2 right-2"
        >
          <Press
            testID={tid('review', 'map', 'recentre')}
            onPress={() => mapRef.current?.animateToRegion(regionAt(shown.current), RECENTRE_MS)}
            accessibilityLabel="Back to the pin"
            hitSlop={6}
            radius={{ rest: 18, pressed: 18 }}
            pressedClassName="bg-sand"
            className="h-9 w-9 items-center justify-center bg-card"
          >
            <IconSymbol
              name="crosshairs-gps"
              size={20}
              color={tokens.foreground}
            />
          </Press>
        </Animated.View>
      ) : null}
    </View>
  );
}
