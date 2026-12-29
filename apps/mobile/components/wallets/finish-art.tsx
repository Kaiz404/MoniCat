import {
  ColorMatrix,
  FractalNoise,
  Group,
  LinearGradient,
  Mask,
  Path,
  RadialGradient,
  Rect,
  vec,
  Canvas,
} from '@shopify/react-native-skia';
import { useMemo } from 'react';
import { useDerivedValue, useSharedValue, type SharedValue } from 'react-native-reanimated';
import {
  cardSweep,
  dotGrid,
  finishTile,
  finishTileCopies,
  holo,
  motionProgress,
  stripes,
  streakWidth,
  stripeBand,
  WALLET_CARD,
  walletBlobs,
  type WalletFinish,
} from '@repo/design';

import { mixHex, withAlpha } from '@/lib/theme/glyph-on';

const INK = '#17181a';

function cssGradientLine(degrees: number, w: number, h: number, x = 0, y = 0) {
  'worklet';
  const a = (degrees * Math.PI) / 180;
  const dx = Math.sin(a);
  const dy = -Math.cos(a);
  const half = (Math.abs(w * dx) + Math.abs(h * dy)) / 2;
  const cx = x + w / 2;
  const cy = y + h / 2;
  return { start: { x: cx - dx * half, y: cy - dy * half }, end: { x: cx + dx * half, y: cy + dy * half } };
}

type FinishArtProps = {
  finish: WalletFinish;
  /** #RRGGBB. */
  color: string;
  width: number;
  height: number;
  clock: SharedValue<number>;
};

/** Over the whole card. Without a `clock` the finish holds still. */
export function FinishCanvas({ clock, ...art }: Omit<FinishArtProps, 'clock'> & { clock?: SharedValue<number> }) {
  const resting = useSharedValue(0);
  return (
    <Canvas
      pointerEvents="none"
      style={{ position: 'absolute', left: 0, top: 0, width: art.width, height: art.height }}
    >
      <FinishArt
        {...art}
        clock={clock ?? resting}
      />
    </Canvas>
  );
}

/** Draw it inside a Canvas or a clip of the card (custom-r1/gen.py `finish_layer`). */
export function FinishArt({ finish, color, width: w, height: h, clock }: FinishArtProps) {
  switch (finish) {
    case 'soft':
      return <Soft width={w} height={h} />;
    case 'plain':
      return null;
    case 'glow':
      return <Glow color={color} width={w} height={h} />;
    case 'grain':
      return <CardGrain width={w} height={h} />;
    case 'stripes':
      return <Stripes color={color} width={w} height={h} />;
    case 'dots':
      return <Dots width={w} height={h} />;
    case 'shine':
      return (
        <>
          <Soft width={w} height={h} />
          <CardSweep width={w} height={h} clock={clock} />
        </>
      );
    case 'holo':
      return <Holo width={w} height={h} clock={clock} />;
    default:
      return <Tiled finish={finish} width={w} height={h} />;
  }
}

function Soft({ width, height }: { width: number; height: number }) {
  return (
    <Group transform={[{ scaleX: width / WALLET_CARD.width }, { scaleY: height / WALLET_CARD.height }]}>
      {[walletBlobs.light, walletBlobs.dark].map((blob) => (
        <Path
          key={blob.d}
          path={blob.d}
          color={blob.color}
          opacity={blob.opacity}
        />
      ))}
    </Group>
  );
}

function Glow({ color, width, height }: { color: string; width: number; height: number }) {
  const rx = width * 1.2;
  const squash = (height * 1.4) / rx;
  return (
    <Group transform={[{ translateX: width }, { scaleY: squash }, { translateX: -width }]}>
      <Rect x={0} y={0} width={width} height={height / squash}>
        <RadialGradient
          c={vec(width, 0)}
          r={rx}
          colors={[mixHex(color, '#ffffff', 0.55), withAlpha(color, 0), withAlpha(mixHex(color, '#000000', 0.22), 0.9)]}
          positions={[0, 0.45, 1]}
        />
      </Rect>
    </Group>
  );
}

function CardGrain({ width, height }: { width: number; height: number }) {
  const sheen = cssGradientLine(160, width, height);
  return (
    <>
      <Rect x={0} y={0} width={width} height={height}>
        <FractalNoise freqX={0.85} freqY={0.85} octaves={2} tileWidth={width} tileHeight={height} />
        <ColorMatrix matrix={[0, 0, 0, 0, 0.09, 0, 0, 0, 0, 0.09, 0, 0, 0, 0, 0.1, 0, 0, 0, 0.55 * 0.55, 0]} />
      </Rect>
      <Rect x={0} y={0} width={width} height={height}>
        <LinearGradient
          start={sheen.start}
          end={sheen.end}
          colors={['rgba(255,255,255,0.18)', 'rgba(255,255,255,0)']}
          positions={[0, 0.7]}
        />
      </Rect>
    </>
  );
}

function Stripes({ color, width, height }: { color: string; width: number; height: number }) {
  const band = stripeBand(width);
  const period = band * 2 + stripes.gap;
  const a = (135 * Math.PI) / 180;
  const [dx, dy] = [Math.sin(a), -Math.cos(a)];
  const tint = withAlpha(mixHex(color, '#ffffff', 0.6), 0.55);
  const edge = band / period;
  return (
    <Rect x={0} y={0} width={width} height={height}>
      <LinearGradient
        start={vec(0, 0)}
        end={vec(dx * period, dy * period)}
        colors={[tint, tint, 'rgba(0,0,0,0)', 'rgba(0,0,0,0)']}
        positions={[0, edge, edge, 1]}
        mode="repeat"
      />
    </Rect>
  );
}

function Dots({ width, height }: { width: number; height: number }) {
  const grid = dotGrid(width);
  const path = useMemo(() => {
    let d = '';
    for (let y = grid / 2; y < height + grid; y += grid) {
      for (let x = grid / 2; x < width + grid; x += grid) {
        d += `M${x - 1.9},${y} a1.9,1.9 0 1,0 3.8,0 a1.9,1.9 0 1,0 -3.8,0 `;
      }
    }
    return d;
  }, [grid, width, height]);
  const fade = cssGradientLine(200, width, height);
  return (
    <Mask
      mask={
        <Rect x={0} y={0} width={width} height={height}>
          <LinearGradient
            start={fade.start}
            end={fade.end}
            colors={['rgba(0,0,0,1)', 'rgba(0,0,0,0)']}
            positions={[0, 0.75]}
          />
        </Rect>
      }
    >
      <Path
        path={path}
        color={withAlpha(INK, 0.22)}
      />
    </Mask>
  );
}

function Tiled({ finish, width, height }: { finish: WalletFinish; width: number; height: number }) {
  const tile = finishTile(finish);
  if (!tile) return null;
  const { scale, at } = finishTileCopies(tile, width, height);
  return at.map(({ x, y }) => (
    <Group key={`${x},${y}`} transform={[{ translateX: x }, { translateY: y }, { scale }]}>
      {tile.marks.map((mark) => (
        <Path
          key={mark.d}
          path={mark.d}
          color={mark.color}
          opacity={mark.opacity}
          style={mark.stroke ? 'stroke' : 'fill'}
          strokeWidth={mark.stroke}
          strokeCap="round"
        />
      ))}
    </Group>
  ));
}

function CardSweep({ width, height, clock }: { width: number; height: number; clock: SharedValue<number> }) {
  const streak = streakWidth(width);
  const { from, to, skew, motion } = cardSweep;
  const transform = useDerivedValue(() => {
    const share = from + (to - from) * motionProgress(clock.get(), motion);
    return [
      { translateX: share * streak + streak / 2 },
      { translateY: height / 2 },
      { skewX: (skew * Math.PI) / 180 },
      { translateX: -streak / 2 },
      { translateY: -height / 2 },
    ];
  });
  return (
    <Group transform={transform}>
      <Rect x={0} y={-height * 0.2} width={streak} height={height * 1.4}>
        <LinearGradient
          start={vec(0, 0)}
          end={vec(streak, 0)}
          colors={['rgba(255,255,255,0)', `rgba(255,255,255,${cardSweep.peak})`, 'rgba(255,255,255,0)']}
        />
      </Rect>
    </Group>
  );
}

function Holo({ width, height, clock }: { width: number; height: number; clock: SharedValue<number> }) {
  const { angle, size, motion } = holo;
  const x = useDerivedValue(() => motionProgress(clock.get(), motion));
  const line = useDerivedValue(() => cssGradientLine(angle, width * size, height * size, -(size - 1) * width * x.get(), (-(size - 1) * height) / 2));
  const start = useDerivedValue(() => line.get().start);
  const end = useDerivedValue(() => line.get().end);
  const rx = width * 0.9;
  const squash = (height * 1.2) / rx;
  return (
    <>
      <Rect x={0} y={0} width={width} height={height} blendMode="softLight" opacity={holo.opacity}>
        <LinearGradient start={start} end={end} colors={[...holo.stops]} />
      </Rect>
      <Group transform={[{ translateX: width * 0.85 }, { scaleY: squash }, { translateX: -width * 0.85 }]}>
        <Rect x={0} y={0} width={width} height={height / squash}>
          <RadialGradient
            c={vec(width * 0.85, 0)}
            r={rx}
            colors={['rgba(255,255,255,0.5)', 'rgba(255,255,255,0)']}
            positions={[0, 0.6]}
          />
        </Rect>
      </Group>
    </>
  );
}
