import * as Location from 'expo-location';
import { router } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AppState,
  Linking,
  useWindowDimensions,
  View,
} from 'react-native';
import MapView, { PROVIDER_GOOGLE } from 'react-native-maps';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useUniwind } from 'uniwind';

import { MapEmpty, MapEmptyNote, type EmptyReason } from '@/components/map/map-empty';
import { MapHeader } from '@/components/map/map-header';
import { MapSheet } from '@/components/map/map-sheet';
import { mapsAvailable } from '@/components/map/maps-available';
import { FALLBACK_REGION } from '@/components/map/map-style';
import { mapStyles } from '@repo/design';
import { PlaceCard, PlaceCardBlank } from '@/components/map/place-card';
import { PlacePins, usePinClusters } from '@/components/map/place-pins';
import { TopPlaces, TopPlacesBlank } from '@/components/map/top-places';
import { usePlaceSources } from '@/components/map/use-places';
import { Button } from '@/components/ui/button';
import { useActivityFilters } from '@/components/activity/use-activity-filters';
import { Blank, blockId } from '@/components/ui/skeleton';
import { Text } from '@/components/ui/text';
import {
  groupPlaces,
  placesTotal,
  regionFor,
  sharePercent,
  zoomMoved,
  type Place,
  type Region,
} from '@repo/core';
import { useLoadState } from '@/lib/store/load-state';
import { tid } from '@/lib/test-ids';
import { deviceCalendar } from '@/lib/dates/device-calendar';

type MapState =
  | { kind: 'loading' }
  | { kind: 'empty'; reason: EmptyReason }
  | { kind: 'places'; locationOff: boolean };

/** XM-Places draws the sheet's top edge at y 448 on an 844 phone. */
const SHEET_TOP_SHARE = 448 / 844;
/** The map runs under the sheet's rounded top. */
const SHEET_OVERLAP = 32;
const HEADER_HEIGHT = 44;

export default function MapScreen() {
  const { height: windowHeight } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const dark = useUniwind().theme === 'dark';
  const sources = usePlaceSources();
  const { currency, transactions, categoryLook } = sources;
  const { filters, row } = useActivityFilters(sources);
  const filterKey = JSON.stringify(filters);
  const loadState = useLoadState(['transactions', 'wallets']);
  const [permission, requestPermission, getPermission] = Location.useForegroundPermissions();
  const mapRef = useRef<MapView>(null);
  const [hasMap] = useState(mapsAvailable);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [region, setRegion] = useState<Region | null>(null);
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);
  const hasLocations = transactions.some((transaction) =>
    transaction.currency === currency && transaction.locationLatitude !== null && transaction.locationLongitude !== null,
  );
  const places = useMemo(
    () => groupPlaces(transactions, { currency, activity: filters }, deviceCalendar),
    [transactions, currency, filters],
  );
  const selected = places.find((place) => place.id === selectedId) ?? places[0] ?? null;
  const clusters = usePinClusters(places, region, size, currency);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (next) => {
      if (next === 'active') void getPermission();
    });
    return () => subscription.remove();
  }, [getPermission]);

  const locationOff = permission?.status === Location.PermissionStatus.DENIED;
  const state: MapState = loadState === 'loading'
    ? { kind: 'loading' }
    : !hasLocations
      ? { kind: 'empty', reason: locationOff ? 'location-off' : 'no-places' }
      : { kind: 'places', locationOff };
  const note = !hasMap ? 'unavailable' : state.kind === 'empty' ? state.reason : null;

  const frame = (points: readonly Place[], minDelta?: number) => {
    const next = regionFor(points, minDelta);
    if (next) mapRef.current?.animateToRegion(next, 350);
  };
  const framed = places.length > 0;
  useEffect(() => {
    if (framed) frame(places);
    // Reframe when the filter changes or the first places arrive, not on every recount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filterKey, framed]);

  const turnOnLocation = async () => {
    const next = permission?.canAskAgain === false ? null : await requestPermission();
    if (!next?.granted) await Linking.openSettings();
  };

  const open = (place: Place) =>
    router.push({ pathname: '/place/[id]', params: { id: place.id, filters: filterKey } });

  const collapsedTop = Math.round(windowHeight * SHEET_TOP_SHARE);
  const total = placesTotal(places);

  return (
    <View className="flex-1 bg-canvas">
      <View style={{ height: collapsedTop + SHEET_OVERLAP }}>
        {hasMap ? (
          <MapView
            ref={mapRef}
            provider={PROVIDER_GOOGLE}
            style={{ flex: 1 }}
            customMapStyle={dark ? mapStyles.dark : mapStyles.light}
            initialRegion={regionFor(places) ?? FALLBACK_REGION}
            showsUserLocation={permission?.granted === true}
            showsMyLocationButton={false}
            toolbarEnabled={false}
            moveOnMarkerPress={false}
            onLayout={(event) => setSize(event.nativeEvent.layout)}
            onRegionChange={(next) =>
              setRegion((current) => (zoomMoved(current, next) ? next : current))
            }
            onRegionChangeComplete={setRegion}
          >
            {state.kind === 'places' ? (
              <PlacePins
                clusters={clusters}
                selectedId={selected?.id ?? null}
                currency={currency}
                look={categoryLook}
                onPick={(cluster) => {
                  setSelectedId(cluster.lead.id);
                  if (cluster.members.length > 1) frame(cluster.members, 0.004);
                }}
              />
            ) : null}
          </MapView>
        ) : (
          <View className="flex-1 bg-sand" />
        )}
        {note ? (
          <MapEmptyNote
            reason={note}
            band={{ top: insets.top + HEADER_HEIGHT, height: collapsedTop - insets.top - HEADER_HEIGHT }}
          />
        ) : null}
      </View>
      <MapHeader
        scope="places"
        title="Where you spend"
        action={
          hasMap && framed
            ? {
                name: 'fit',
                icon: 'crosshairs-gps',
                label: 'Fit all places',
                onPress: () => frame(places),
              }
            : undefined
        }
      />
      <MapSheet
        collapsedTop={collapsedTop}
        expandedTop={insets.top + 56}
        windowHeight={windowHeight}
      >
        {state.kind === 'empty' ? (
          <MapEmpty
            reason={state.reason}
            currency={currency}
            onTurnOnLocation={() => void turnOnLocation()}
            onAddExpense={() => router.push('/transaction/new')}
            onPastExpense={() => router.dismissTo('/activity')}
          />
        ) : null}
        {state.kind === 'places' || state.kind === 'loading' ? (
          <Blank>
            {state.kind === 'places' && state.locationOff ? (
              <View className="flex-row items-center gap-2 rounded-full bg-sand py-1 pl-4 pr-1">
                <Text
                  className="min-w-0 flex-1 text-[14px] leading-[19px] text-foreground"
                  numberOfLines={2}
                >
                  Location is off, so new expenses get no place.
                </Text>
                <Button
                  testID={tid('map', 'location-off', 'turn-on')}
                  label="Turn on"
                  variant="tertiary"
                  onPress={() => void turnOnLocation()}
                />
              </View>
            ) : null}
            <View nativeID={blockId('map-chips')}>{row}</View>
            {state.kind === 'loading' ? (
              <View className="mt-1">
                <PlaceCardBlank />
              </View>
            ) : selected ? (
              <View className="mt-1">
                <PlaceCard
                  place={selected}
                  look={categoryLook(selected.categories[0]?.categoryId ?? null)}
                  currency={currency}
                  sentence={`${sharePercent(selected.totalMinor, total)}% of the total at all matching places.`}
                  onOpen={() => open(selected)}
                />
              </View>
            ) : null}
            {state.kind === 'loading' ? (
              <TopPlacesBlank />
            ) : (
              <TopPlaces
                places={places}
                currency={currency}
                look={categoryLook}
                onOpen={open}
                emptyLine="No places match these filters."
              />
            )}
          </Blank>
        ) : null}
      </MapSheet>
    </View>
  );
}
