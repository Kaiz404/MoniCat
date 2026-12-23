import type { WalletFinish } from '@repo/types';

import { PATTERN_MAX_WIDTH, WALLET_CARD } from './finishes';
import { f1 } from './shapes';

/**
 * A finish drawn as one flat tile: paths in White or Ink alone, so it reads on every wallet colour in
 * both themes. White stays at or under 30% and Ink at or under 10% wherever words sit, which keeps the
 * card's text at 4.5:1 (apps/mobile wallet-hero.test.tsx). Sizes are for the 148 card; `finishTileWidth` scales it.
 */
export type FinishTile = {
  width: number;
  height: number;
  /** Repeats across from the left, or stands once at the right edge. */
  across: 'repeat' | 'right';
  /** Repeats down from the top, or stands once on the bottom edge. */
  down: 'repeat' | 'bottom';
  marks: readonly FinishMark[];
};

type FinishMark = {
  d: string;
  color: '#ffffff' | '#17181a';
  opacity: number;
  /** A line this wide, round at its ends; none fills the path. */
  stroke?: number;
};

const WHITE = '#ffffff';
const INK = '#17181a';
const W = WALLET_CARD.width;

/** Five swells, each its own tone. Every crest repeats within the tile, so tiles join. */
function waves(): FinishTile {
  const height = 140;
  const crest = (y: number, amp: number, turns: number, phase: number, back = false) => {
    const points: string[] = [];
    for (let i = 0; i <= 37; i++) {
      const x = (back ? 37 - i : i) * 4;
      points.push(`${x},${f1(y + amp * Math.sin((2 * Math.PI * turns * x) / W + phase))}`);
    }
    return points.join(' L');
  };
  const crests = [
    [height - 76, 5, 1, 0.4],
    [height - 58, 6, 1, 2.1],
    [height - 40, 5, 1, 4],
    [height - 21, 5, 1, 5.6],
  ] as const;
  const tones = [
    [WHITE, 0.12],
    [WHITE, 0.24],
    [INK, 0.06],
    [WHITE, 0.3],
  ] as const;
  return {
    width: W,
    height,
    across: 'repeat',
    down: 'bottom',
    marks: crests.map(([y, amp, turns, phase], index) => {
      const next = crests[index + 1];
      const under = next ? crest(next[0], next[1], next[2], next[3], true) : `${W},${height} L0,${height}`;
      const [color, opacity] = tones[index]!;
      return { d: `M${crest(y, amp, turns, phase)} L${under} Z`, color, opacity };
    }),
  };
}

/** Gingham: pale bands across and down, brighter where they cross. */
function gingham(): FinishTile {
  const [columns, rows] = [6, 4];
  const size = W / columns;
  const band = f1(size / 2);
  const height = rows * size;
  let across = '';
  let down = '';
  for (let i = 0; i < rows; i++) across += `M0,${f1(i * size)} h${W} v${band} h-${W} Z `;
  for (let i = 0; i < columns; i++) down += `M${f1(i * size)},0 h${band} V${f1(height)} h-${band} Z `;
  return {
    width: W,
    height,
    across: 'repeat',
    down: 'repeat',
    marks: [
      { d: across, color: WHITE, opacity: 0.16 },
      { d: down, color: WHITE, opacity: 0.16 },
    ],
  };
}

/** A half sun on the bottom edge with rays fanning over the card, and on past its left on a wide band. */
function sunrise(): FinishTile {
  const [width, height, reach, rays] = [W * 8, 140, W * 8, 11];
  const cx = width - 36;
  const step = Math.PI / (rays * 2 - 1);
  let fan = '';
  for (let i = 0; i < rays; i++) {
    const [a, b] = [Math.PI + i * 2 * step, Math.PI + (i * 2 + 1) * step];
    const point = (angle: number, r: number) => `${f1(cx + r * Math.cos(angle))},${f1(height + r * Math.sin(angle))}`;
    fan += `M${point(a, 26)} L${point(a, reach)} L${point(b, reach)} L${point(b, 26)} Z `;
  }
  return {
    width,
    height,
    across: 'right',
    down: 'bottom',
    marks: [
      { d: fan, color: WHITE, opacity: 0.18 },
      { d: `M${cx - 21},${height} a21,21 0 0,1 42,0 Z`, color: WHITE, opacity: 0.3 },
    ],
  };
}

type Cut = readonly [from: string, to: string];

/** Joins loose segments end to end and rounds the corners: each point pulls a curve between its neighbours' middles. */
function smoothLines(cuts: readonly Cut[]): string {
  const ends = new Map<string, Set<Cut>>();
  for (const cut of cuts) for (const end of cut) ends.set(end, (ends.get(end) ?? new Set()).add(cut));
  const left = new Set(cuts);
  const walk = (from: string) => {
    const line: string[] = [];
    for (let at = from; ; ) {
      const cut = [...(ends.get(at) ?? [])].find((each) => left.has(each));
      if (!cut) return line;
      left.delete(cut);
      at = cut[0] === at ? cut[1] : cut[0];
      line.push(at);
    }
  };
  const middle = (a: string, b: string) => {
    const [[ax, ay], [bx, by]] = [a.split(',').map(Number), b.split(',').map(Number)];
    return `${f1((ax! + bx!) / 2)},${f1((ay! + by!) / 2)}`;
  };
  let d = '';
  for (const cut of cuts) {
    if (!left.has(cut)) continue;
    const line = [...walk(cut[0]).reverse(), cut[0]];
    const start = line[0]!;
    const whole = [...line.slice(0, -1), cut[0], ...walk(cut[0])];
    const closed = start === whole[whole.length - 1];
    const inner = closed ? whole : whole.slice(1, -1);
    d += `M${closed ? middle(whole[0]!, whole[1]!) : start} `;
    for (let i = closed ? 1 : 0; i < inner.length; i++) {
      const next = closed ? inner[i + 1] ?? inner[1]! : inner[i + 1];
      d += `Q${inner[i]} ${next ? middle(inner[i]!, next) : whole[whole.length - 1]} `;
    }
  }
  return d;
}

/** Map lines: the levels of a height field that repeats both ways, traced over a 4-unit grid. */
function contour(): FinishTile {
  const [height, step] = [96, 4];
  const wave = (x: number, y: number, m: number, n: number, phase: number) =>
    Math.sin(2 * Math.PI * ((m * x) / W + (n * y) / height) + phase);
  const at = (x: number, y: number) =>
    wave(x, y, 1, 0, 0.6) + wave(x, y, 1, 1, 2.4) + 0.8 * wave(x, y, 2, -1, 4.1) + 0.5 * wave(x, y, -1, 2, 1.2);
  const level = (value: number) => {
    const cuts: Cut[] = [];
    // An edge is always cut from its lower corner, so the two cells sharing it name the same point.
    const cross = (x: number, y: number, dx: number, dy: number) => {
      const [a, b] = [at(x, y) - value, at(x + dx, y + dy) - value];
      if (a < 0 === b < 0) return [];
      const share = a / (a - b);
      return [`${f1(x + dx * share)},${f1(y + dy * share)}`];
    };
    for (let y = 0; y < height; y += step) {
      for (let x = 0; x < W; x += step) {
        const points = [...cross(x, y, step, 0), ...cross(x + step, y, 0, step), ...cross(x, y + step, step, 0), ...cross(x, y, 0, step)];
        for (let i = 0; i + 1 < points.length; i += 2) if (points[i] !== points[i + 1]) cuts.push([points[i]!, points[i + 1]!]);
      }
    }
    return smoothLines(cuts);
  };
  return {
    width: W,
    height,
    across: 'repeat',
    down: 'repeat',
    marks: [{ d: [-1.6, -0.8, 0, 0.8, 1.6].map(level).join(''), color: WHITE, opacity: 0.28, stroke: 1.2 }],
  };
}

const tiles = { waves, gingham, sunrise, contour } satisfies Record<string, () => FinishTile>;
type TiledFinish = keyof typeof tiles;
const drawn = new Map<TiledFinish, FinishTile>();

/** The tile a finish draws, or null for one with its own drawing. Built on first use, then kept. */
export function finishTile(finish: WalletFinish): FinishTile | null {
  if (!Object.hasOwn(tiles, finish)) return null;
  const id = finish as TiledFinish;
  const known = drawn.get(id);
  if (known) return known;
  const tile = tiles[id]();
  drawn.set(id, tile);
  return tile;
}

/** Where each copy of a tile starts on a finish `width` by `height`, and how far it scales. */
export function finishTileCopies(tile: FinishTile, width: number, height: number) {
  const scale = Math.min(width, PATTERN_MAX_WIDTH) / W;
  const [w, h] = [tile.width * scale, tile.height * scale];
  const across = tile.across === 'right' ? [width - w] : Array.from({ length: Math.ceil(width / w - 0.01) }, (_, i) => i * w);
  const down = tile.down === 'bottom' ? [height - h] : Array.from({ length: Math.ceil(height / h - 0.01) }, (_, i) => i * h);
  return { scale, at: down.flatMap((y) => across.map((x) => ({ x, y }))) };
}

/** The tile as a standalone SVG, for a CSS background. */
export function finishTileSvg(tile: FinishTile): string {
  const paths = tile.marks.map(({ d, color, opacity, stroke }) =>
    stroke
      ? `<path d="${d}" fill="none" stroke="${color}" stroke-opacity="${opacity}" stroke-width="${stroke}" stroke-linecap="round"/>`
      : `<path d="${d}" fill="${color}" fill-opacity="${opacity}"/>`,
  );
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${tile.width} ${tile.height}">${paths.join('')}</svg>`;
}
