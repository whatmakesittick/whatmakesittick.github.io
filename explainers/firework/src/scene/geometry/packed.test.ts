import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { PACKING_IDS } from '../../ids';
import type { PackingId, Star } from '../../ids';
import { FUSE_PATH } from '../../model/geometry';
import { starList } from '../../model/packing';
import { KEY_DIRECTION } from '../lighting';
import { GRAIN_LIMIT, packGrains, starsInCut } from './packed';

const NEXT_ROW_DEPTH = 13;

function grainPlaces(packing: PackingId): Vector3[] {
  const balls = starsInCut(starList(packing)).map(({ place, size }) => ({
    centre: new Vector3(...place),
    radius: size / 2,
  }));
  return packGrains(packing, balls, KEY_DIRECTION).map(({ matrix }) =>
    new Vector3().setFromMatrixPosition(matrix),
  );
}

function isBehindTheFuse({ place: [x, y] }: Star): boolean {
  return Math.abs(x) < FUSE_PATH.width / 2 && y < FUSE_PATH.top;
}

function rowBehindTheFace(packing: PackingId): Star[] {
  return starList(packing).filter(
    ({ place, size }) => place[2] < -size / 2 && place[2] > -NEXT_ROW_DEPTH,
  );
}

describe('the packing in the cut', () => {
  it.each(PACKING_IDS)('draws only stars that reach the face in the %s', (packing) => {
    const drawn = starsInCut(starList(packing));
    expect(drawn.length).toBeGreaterThan(0);
    drawn.forEach(({ place, size }) => expect(Math.abs(place[2])).toBeLessThanOrEqual(size / 2));
  });

  it.each(['double', 'ring'] as const)('buries the next row of the %s in grains', (packing) => {
    const buried = rowBehindTheFace(packing).filter((star) => !isBehindTheFuse(star));
    const grains = grainPlaces(packing);
    expect(buried.length).toBeGreaterThan(0);
    buried.forEach(({ place: [x, y], size }) => {
      const over = grains.filter((grain) => Math.hypot(grain.x - x, grain.y - y) < size / 2);
      expect(over.length).toBeGreaterThan(0);
    });
  });

  it('cuts one star of the ring on each side', () => {
    const ring = starsInCut(starList('ring')).filter(({ layer }) => layer !== 'inner');
    expect(ring.map(({ place }) => Math.sign(place[0])).sort()).toEqual([-1, 1]);
  });

  it.each(PACKING_IDS)('has room for every grain around the %s', (packing) => {
    expect(grainPlaces(packing).length).toBeLessThanOrEqual(GRAIN_LIMIT);
  });
});
