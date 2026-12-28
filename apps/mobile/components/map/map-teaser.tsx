import type { CurrencyCode } from '@repo/types';
import { useMemo, useState } from 'react';
import { View } from 'react-native';
import MapView, { PROVIDER_GOOGLE } from 'react-native-maps';
import { useUniwind } from 'uniwind';

import { mapsAvailable } from '@/components/map/maps-available';
import { FALLBACK_REGION } from '@/components/map/map-style';
import { miniMapStyles } from '@repo/design';
import { PlacePins, usePinClusters } from '@/components/map/place-pins';
import { usePlaceSources } from '@/components/map/use-places';
import { IconSymbol } from '@/components/ui/icon-symbol';
import { Press } from '@/components/ui/press';
import { SectionHead } from '@/components/ui/section-head';
import { Text } from '@/components/ui/text';
import { useThemeTokens } from '@/hooks/use-theme-tokens';
import { tid } from '@/lib/test-ids';
import { formatMoney, groupPlaces, regionFor, type Place } from '@repo/core';
import { deviceCalendar } from '@/lib/dates/device-calendar';

const HEIGHT = 168;
const LABELS = 3;
/** Only the biggest places: at this size more pins overlap and clip at the edge. */
const PINS = 3;
/** Room around the outermost pins, which are wider than the point they sit on. */
const ZOOM_OUT = 2;

export function useMonthPlaces(
  transactions: Parameters<typeof groupPlaces>[0],
  month: string,
  daysInMonth: number,
  currency: CurrencyCode,
) {
  return useMemo(
    () =>
      groupPlaces(transactions, {
        currency,
        range: { from: `${month}-01`, to: `${month}-${daysInMonth}` },
      }, deviceCalendar),
    [transactions, month, daysInMonth, currency],
  );
}

type MapTeaserProps = {
  places: readonly Place[];
  currency: CurrencyCode;
  onOpen: () => void;
};

/** Lite mode draws one still image, which scrolls with the page and takes no touches. */
export function MapTeaser({
  places,
  currency,
  onOpen,
}: MapTeaserProps) {
  const tokens = useThemeTokens();
  const dark = useUniwind().theme === 'dark';
  const { categoryLook } = usePlaceSources();
  const [hasMap] = useState(mapsAvailable);
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);
  const shown = useMemo(() => places.slice(0, PINS), [places]);
  const region = useMemo(() => {
    const framed = regionFor(shown);
    return framed
      ? {
          ...framed,
          latitudeDelta: framed.latitudeDelta * ZOOM_OUT,
          longitudeDelta: framed.longitudeDelta * ZOOM_OUT,
        }
      : FALLBACK_REGION;
  }, [shown]);
  const clusters = usePinClusters(shown, region, size, currency);
  const label = shown.length
    ? `Where you spend. Biggest: ${places
        .slice(0, LABELS)
        .map(
          (place) =>
            `${place.name} ${formatMoney(place.totalMinor, currency)}`,
        )
        .join(', ')}. Open the map`
    : 'Where you spend. Open the map';

  return (
    <Press
      testID={tid('home', 'open-map')}
      accessibilityLabel={label}
      onPress={onOpen}
      pressedClassName="bg-transparent"
      className="gap-2"
    >
      <SectionHead title="Where you spend">
        <View className="flex-row items-center gap-0.5">
          <Text className="text-[15px] leading-[21px] font-display-semibold text-deep-mint">
            Open map
          </Text>
          <IconSymbol
            name="chevron-right"
            size={18}
            color={tokens.deepMint}
          />
        </View>
      </SectionHead>
      <View
        pointerEvents="none"
        importantForAccessibility="no-hide-descendants"
        className="overflow-hidden rounded-card bg-sand-light"
        style={{ height: HEIGHT }}
        onLayout={(event) => setSize(event.nativeEvent.layout)}
      >
        {hasMap ? (
          <MapView
            liteMode
            provider={PROVIDER_GOOGLE}
            style={{ flex: 1 }}
            customMapStyle={dark ? miniMapStyles.dark : miniMapStyles.light}
            initialRegion={region}
            toolbarEnabled={false}
            moveOnMarkerPress={false}
          >
            <PlacePins
              clusters={clusters}
              selectedId={null}
              currency={currency}
              look={categoryLook}
              onPick={() => undefined}
            />
          </MapView>
        ) : null}
      </View>
    </Press>
  );
}
