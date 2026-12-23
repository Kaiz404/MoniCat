import { describe, expect, it } from 'vitest';

import { finishTile, finishTileCopies, finishTileSvg } from '../field-art';
import { walletFinishIds } from '@repo/types';

const tile = (id: 'waves' | 'gingham' | 'sunrise' | 'contour') => finishTile(id)!;

describe('finish tiles', () => {
  it('draw Waves, Gingham, Sunrise and Contour, and leave the other finishes their own drawing', () => {
    expect(walletFinishIds.filter((id) => finishTile(id))).toEqual(['waves', 'gingham', 'sunrise', 'contour']);
  });

  it('hold only finite numbers', () => {
    for (const id of ['waves', 'gingham', 'sunrise', 'contour'] as const) {
      for (const mark of tile(id).marks) expect(mark.d).toMatch(/^[MLHVQhvaZ\d\s.,-]+$/);
    }
  });

  it('stand Waves on the bottom edge and repeat them along a wide band, at the size of a 390 one', () => {
    expect(finishTileCopies(tile('waves'), 148, 96)).toEqual({ scale: 1, at: [{ x: 0, y: -44 }] });
    const wide = finishTileCopies(tile('waves'), 1000, 200);
    expect(wide.scale).toBeCloseTo(390 / 148);
    expect(wide.at.map(({ x }) => Math.round(x))).toEqual([0, 390, 780]);
  });

  it('join: a wave leaves the tile at the height it enters', () => {
    for (const { d } of tile('waves').marks) {
      const ys = [...d.split(' Z')[0]!.matchAll(/(?:^M|L)(0|148),([\d.]+)/g)].map(([, x, y]) => [x, y]);
      const top = (x: string) => ys.find(([at]) => at === x)?.[1];
      expect(top('0')).toBe(top('148'));
    }
  });

  it('pin the sun to the right edge at any width', () => {
    for (const width of [148, 350, 1000]) {
      const { scale, at } = finishTileCopies(tile('sunrise'), width, 96);
      expect(at).toHaveLength(1);
      expect(at[0]!.x + tile('sunrise').width * scale).toBeCloseTo(width);
    }
  });

  it('write a tile as one SVG', () => {
    const svg = finishTileSvg(tile('contour'));
    expect(svg).toMatch(/^<svg xmlns="http:\/\/www.w3.org\/2000\/svg" viewBox="0 0 148 96"><path d="M.*stroke-linecap="round"\/><\/svg>$/);
  });
});
