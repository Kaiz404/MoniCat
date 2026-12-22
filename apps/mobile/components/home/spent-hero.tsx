import { useFocusEffect, useIsFocused } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, useWindowDimensions, View } from 'react-native';
import { GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  useAnimatedProps,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';

import { useHeldPick } from '@/components/charts/held-pick';
import { IconSymbol } from '@/components/ui/icon-symbol';
import { Press } from '@/components/ui/press';
import { blockId, Bone, BoneLine } from '@/components/ui/skeleton';
import { TintBubble } from '@/components/ui/transaction-row';
import { Text } from '@/components/ui/text';
import { useThemeTokens, type ThemeTokens } from '@/hooks/use-theme-tokens';
import { tid } from '@/lib/test-ids';
import { withAlpha } from '@/lib/theme/glyph-on';
import {
  formatMoney,
  currencySymbol,
  heroRingAt,
  heroRingTracks,
  heroRings,
  HERO_RINGS_MOST,
  totalOf,
  type CategoryAmount,
  type FinanceCategory,
  type HeroRings,
} from '@repo/core';
import { springs } from '@repo/design';

import { categoryLook, type CategoryLook } from './category-look';

const BOX = 148;
/** A full share would close the round caps over each other. */
const MOST = 0.9999;
/** Longer than the biggest ring's circumference, so one dash draws any ring's arc and its gap never wraps. */
const DASH = Math.PI * BOX;
const FADE = 0.28;
const FADE_TIMING = { duration: 150 };
const LIST_ROWS = 3;
const HERO_FRAME = 'min-h-[196px] flex-row items-center gap-[18px]';
const HERO_BLOCK = blockId('hero');
const LEGEND_FRAME = 'min-h-7 flex-row items-center gap-2';
/** Room for all three rows whatever the period holds, so the figure never moves when the data lands (#273). */
const LEGEND_BOX = 'mt-3 min-h-[88px] gap-0.5';
const LEGEND_BLOCK = blockId('hero-legend');
const AMOUNT_LINE = 42;
const LABEL_TEXT = 'min-w-0 shrink font-display-semibold text-[14px] leading-[18px] text-on-field-2';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

let sweptThisSession = false;

/** How long a change held while Home was covered waits after Home is back, for the page above to slide away. */
const REFOCUS_MS = 380;

export type HeroPart = CategoryLook & { amountMinor: number };

export type Hero = { totalMinor: number; rings: HeroRings; parts: readonly HeroPart[] };

export function spentHero(
  amounts: readonly CategoryAmount[],
  categoriesById: Readonly<Record<string, FinanceCategory>>,
  tokens: ThemeTokens,
): Hero {
  const rings = heroRings(amounts, BOX);
  return {
    totalMinor: totalOf(amounts),
    rings,
    parts: rings.slices.map((slice) => ({
      ...categoryLook(slice, categoriesById, tokens),
      amountMinor: slice.amountMinor,
    })),
  };
}

/** Where a ring slot is drawn: a ring that leaves keeps a slot, so it shrinks away instead of vanishing. */
type RingFrame = { radius: number; stroke: number; share: number; track: number };

function ringFrames({ totalMinor, rings: { radii, stroke }, parts }: Hero): RingFrame[] {
  const innermost = radii[radii.length - 1]!;
  return Array.from({ length: HERO_RINGS_MOST }, (_, ring) => ({
    radius: radii[ring] ?? innermost,
    stroke,
    share: parts[ring] && totalMinor > 0 ? parts[ring].amountMinor / totalMinor : 0,
    track: ring < radii.length ? 1 : 0,
  }));
}

function RingSlot({
  to,
  from,
  color,
  track,
  delay,
  faded,
}: {
  to: RingFrame;
  from: RingFrame;
  color: string | undefined;
  track: string;
  delay: number;
  faded: boolean;
}) {
  const reduceMotion = useReducedMotion();
  const [first] = useState(() => !sweptThisSession);
  const radius = useSharedValue(from.radius);
  const stroke = useSharedValue(from.stroke);
  const shown = useSharedValue(reduceMotion ? to.share : from.share);
  const tracked = useSharedValue(from.track);
  const lit = useSharedValue(1);
  const kept = useRef(color);
  if (color) kept.current = color;
  useEffect(() => {
    const move = (value: number) => (reduceMotion ? value : withSpring(value, springs.value));
    radius.set(move(to.radius));
    stroke.set(move(to.stroke));
    tracked.set(move(to.track));
    if (reduceMotion) shown.set(to.share);
    else shown.set(withDelay(first ? delay : 0, withSpring(to.share, springs.value)));
  }, [to.radius, to.stroke, to.share, to.track, delay, first, reduceMotion, radius, stroke, shown, tracked]);
  useEffect(() => {
    lit.set(withTiming(faded ? FADE : 1, FADE_TIMING));
  }, [faded, lit]);
  const trackProps = useAnimatedProps(() => ({
    r: radius.get(),
    strokeWidth: stroke.get(),
    strokeOpacity: Math.min(Math.max(tracked.get(), 0), 1),
  }));
  const arcProps = useAnimatedProps(() => ({
    r: radius.get(),
    strokeWidth: stroke.get(),
    strokeDashoffset: DASH - 2 * Math.PI * radius.get() * Math.min(Math.max(shown.get(), 0), MOST),
    strokeOpacity: shown.get() > 0.001 ? lit.get() : 0,
  }));
  return (
    <>
      <AnimatedCircle
        cx={BOX / 2}
        cy={BOX / 2}
        fill="none"
        stroke={track}
        animatedProps={trackProps}
      />
      {kept.current ? (
        <AnimatedCircle
          cx={BOX / 2}
          cy={BOX / 2}
          fill="none"
          stroke={kept.current}
          strokeLinecap="round"
          strokeDasharray={`${DASH} ${DASH}`}
          transform={`rotate(-90 ${BOX / 2} ${BOX / 2})`}
          animatedProps={arcProps}
        />
      ) : null}
    </>
  );
}

function bigSize(amountMinor: number, whole: string): number {
  if (whole.length > 11) return 22;
  if (whole.length > 9) return 26;
  if (whole.length > 7) return 30;
  return amountMinor >= 100000 ? 38 : 46;
}

function BigAmount({ amountMinor, currency }: { amountMinor: number; currency: string }) {
  const symbol = currencySymbol(currency);
  const [whole = '', cents] = formatMoney(amountMinor, currency).replace(symbol, '').split('.');
  const big = bigSize(amountMinor, whole);
  const small = Math.round(big * 0.36);
  const raised = Math.round(big * 0.1);
  return (
    <View
      className="flex-row items-start"
      accessible={false}
    >
      {symbol ? (
        <Text
          className="font-display-bold text-on-field"
          style={{ fontSize: small, lineHeight: small, marginTop: raised, marginRight: Math.round(big * 0.05), letterSpacing: -0.01 * small }}
        >
          {symbol}
        </Text>
      ) : null}
      <Text
        className="min-w-0 shrink font-display-bold text-on-field"
        style={{ fontSize: big, lineHeight: Math.round(big * 0.92), letterSpacing: -0.035 * big, fontVariant: ['tabular-nums'] }}
        numberOfLines={1}
        adjustsFontSizeToFit
      >
        {amountMinor ? whole : '0'}
      </Text>
      {amountMinor && cents ? (
        <Text
          className="font-display-bold text-on-field"
          style={{ fontSize: small, lineHeight: small, marginTop: raised, letterSpacing: -0.01 * small }}
        >
          .{cents}
        </Text>
      ) : null}
    </View>
  );
}

/** The rings' label says all of this, so a screen reader hears it once. */
const UNSAID = { accessibilityElementsHidden: true, importantForAccessibility: 'no-hide-descendants' } as const;

function LegendRow({ part, currency }: { part: HeroPart; currency: string }) {
  return (
    <View className={LEGEND_FRAME}>
      <TintBubble
        icon={part.icon}
        color={part.color}
        size={22}
      />
      <Text
        numberOfLines={2}
        className="min-w-0 flex-1 font-display-semibold text-[13px] leading-[18px] text-on-field-2"
      >
        {part.name}
      </Text>
      <Text
        className="shrink font-display-bold text-[15px] leading-[20px] text-on-field"
        style={{ fontVariant: ['tabular-nums'], maxWidth: '55%' }}
        numberOfLines={1}
        adjustsFontSizeToFit
      >
        {formatMoney(part.amountMinor, currency)}
      </Text>
    </View>
  );
}

export function SpentHero({
  hero,
  currency,
  period,
  onOpen,
}: {
  hero: Hero;
  currency: string;
  period: string;
  onOpen?: () => void;
}) {
  const tokens = useThemeTokens();
  const { fontScale } = useWindowDimensions();
  const { totalMinor, rings, parts } = hero;
  useEffect(() => {
    if (parts.length) sweptThisSession = true;
  }, [parts.length]);
  // A frozen screen, or a system dialog over Moni mid-grow, brings rings back with their first-render props, so a grown arc shows nothing. Leaving remounts them from what they last drew.
  const [visit, setVisit] = useState(0);
  const redraw = useCallback(() => setVisit((count) => count + 1), []);
  useFocusEffect(useCallback(() => redraw, [redraw]));
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') redraw();
    });
    return () => subscription.remove();
  }, [redraw]);
  const frames = ringFrames(hero);
  const framesKey = JSON.stringify(frames);
  // A change while another page covers Home (an entry approved from the capture page) waits, and
  // morphs once Home is back in front and the page above has slid away.
  const focused = useIsFocused();
  const [seen, setSeen] = useState(frames);
  const drawn = useRef(frames.map((frame) => ({ ...frame, share: 0 })));
  const wasFocused = useRef(focused);
  useEffect(() => {
    if (!focused) {
      wasFocused.current = false;
      return;
    }
    const next = JSON.parse(framesKey) as RingFrame[];
    if (wasFocused.current) {
      setSeen(next);
      return;
    }
    wasFocused.current = true;
    const timer = setTimeout(() => setSeen(next), REFOCUS_MS);
    return () => clearTimeout(timer);
  }, [focused, framesKey]);
  useEffect(() => {
    drawn.current = seen;
  });
  const { picked, gesture, onTouchStart } = useHeldPick({
    testID: 'home.hero',
    scope: period,
    at: (x, y) => heroRingAt(rings, Math.hypot(x - BOX / 2, y - BOX / 2)),
  });
  const shown = picked === null ? undefined : parts[picked];
  const track = withAlpha(tokens.onField, 0.11);
  const said = parts.length
    ? `${formatMoney(totalMinor, currency)} spent ${period}: ${parts.map((part) => `${part.name} ${formatMoney(part.amountMinor, currency)}`).join(', ')}`
    : `Nothing spent ${period}`;
  const listed = parts.slice(0, LIST_ROWS).map((part) => (
    <LegendRow
      key={part.key}
      part={part}
      currency={currency}
    />
  ));
  const opens = parts.length > 0 && onOpen !== undefined;
  const side = (
    <View {...UNSAID}>
      <View className="flex-row items-center gap-0.5">
        <Text
          numberOfLines={1}
          adjustsFontSizeToFit
          className={LABEL_TEXT}
        >
          {shown ? shown.name : 'Spent'}
        </Text>
        {opens ? (
          <IconSymbol
            name="chevron-right"
            size={16}
            color={tokens.onField2}
          />
        ) : null}
      </View>
      <View
        className="mt-1"
        style={{ minHeight: AMOUNT_LINE * fontScale }}
      >
        <BigAmount
          amountMinor={shown ? shown.amountMinor : totalMinor}
          currency={currency}
        />
      </View>
      <View
        nativeID={LEGEND_BLOCK}
        className={LEGEND_BOX}
      >
        {listed}
      </View>
    </View>
  );
  return (
    <View
      nativeID={HERO_BLOCK}
      className={HERO_FRAME}
    >
      <GestureDetector gesture={gesture}>
        <View
          collapsable={false}
          onTouchStart={onTouchStart}
          accessible
          accessibilityRole="image"
          accessibilityLabel={said}
        >
          <Svg
            width={BOX}
            height={BOX}
          >
            {seen.map((frame, ring) => (
              <RingSlot
                key={`${ring}-${visit}`}
                to={frame}
                from={drawn.current[ring] ?? frame}
                color={parts[ring]?.mark}
                track={track}
                delay={200 + ring * 120}
                faded={shown !== undefined && picked !== ring}
              />
            ))}
          </Svg>
        </View>
      </GestureDetector>
      {opens ? (
        <Press
          testID={tid('home', 'hero', 'categories')}
          accessibilityLabel="See every category"
          className="min-w-0 flex-1"
          onPress={onOpen}
        >
          {side}
        </Press>
      ) : (
        <View className="min-w-0 flex-1">{side}</View>
      )}
    </View>
  );
}

const BLANK_LEGEND = [72, 60, 84] as const;

export function SpentHeroBlank({ rings }: { rings: number }) {
  const tokens = useThemeTokens();
  const { fontScale } = useWindowDimensions();
  const tracks = heroRingTracks(rings, BOX);
  const track = withAlpha(tokens.onField, 0.11);
  return (
    <View
      nativeID={HERO_BLOCK}
      className={HERO_FRAME}
    >
      <Svg
        width={BOX}
        height={BOX}
      >
        {tracks.radii.map((radius) => (
          <Circle
            key={radius}
            cx={BOX / 2}
            cy={BOX / 2}
            r={radius}
            fill="none"
            stroke={track}
            strokeWidth={tracks.stroke}
          />
        ))}
      </Svg>
      <View className="min-w-0 flex-1">
        <Text className={LABEL_TEXT}>Spent</Text>
        <View
          className="mt-1 justify-center"
          style={{ minHeight: AMOUNT_LINE * fontScale }}
        >
          <Bone
            tone="field"
            className="h-9 w-[132px] rounded-full"
          />
        </View>
        <View
          nativeID={LEGEND_BLOCK}
          className={LEGEND_BOX}
        >
          {BLANK_LEGEND.slice(0, Math.min(rings, LIST_ROWS)).map((width) => (
            <View
              key={width}
              className={LEGEND_FRAME}
            >
              <Bone
                tone="field"
                className="h-[22px] w-[22px] rounded-full"
              />
              <View className="min-w-0 flex-1">
                <BoneLine
                  variant={{ size: 13, line: 18 }}
                  width={width}
                  tone="field"
                />
              </View>
              <BoneLine
                variant={{ size: 15, line: 20 }}
                width={64}
                tone="field"
              />
            </View>
          ))}
        </View>
      </View>
    </View>
  );
}
