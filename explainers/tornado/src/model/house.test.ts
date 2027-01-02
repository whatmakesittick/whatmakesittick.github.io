import { describe, expect, it } from 'vitest';
import { PIECE_KIND_IDS } from '../ids';
import type { PieceKind } from '../ids';
import { GUST_RANGE, QUIET_GUST_KMH } from './damage';
import {
  FLIGHT_KMH,
  HOUSE,
  HOUSE_PIECES,
  HOUSE_WIND_DEG,
  WIND_IN_HOUSE,
  placeOf,
  farWallStands,
  roofStands,
  roomStandsAlone,
} from './house';
import { HOUSE_AT } from './layout';
import { counterclockwiseAt, planDistance, towardsBearing } from './scale';
import { dayTornado } from './tornado';
import { MOMENTS } from './clock';

function lost(kind: PieceKind, gustKmh: number): number {
  const all = HOUSE_PIECES.filter((piece) => piece.kind === kind);
  return all.filter((piece) => gustKmh > piece.failsKmh).length / all.length;
}

describe('the house', () => {
  it('is whole before the scale begins and uses every kind of piece', () => {
    HOUSE_PIECES.forEach((piece) => {
      const { at, share } = placeOf(piece, QUIET_GUST_KMH);
      expect(share).toBe(0);
      expect(at).toEqual(piece.at);
    });
    expect(new Set(HOUSE_PIECES.map(({ kind }) => kind))).toEqual(new Set(PIECE_KIND_IDS));
    expect(HOUSE_PIECES.length).toBeLessThan(200);
  });

  it('loses its pieces at the wind speeds of the official table', () => {
    expect(lost('gutter', 127)).toBe(1);
    expect(lost('shingles', 127)).toBeGreaterThan(0.05);
    expect(lost('shingles', 127)).toBeLessThan(0.2);
    expect(lost('glass', 140)).toBe(0);
    expect(lost('glass', 154)).toBe(1);
    expect([lost('garageDoor', 156), lost('chimney', 156), lost('porch', 156)]).toEqual([1, 1, 1]);
    expect(lost('shingles', 165)).toBeGreaterThan(0.2);
    expect([lost('truss', 180), lost('truss', 196)]).toEqual([0, 1]);
    expect([lost('outerWall', 196), lost('outerWall', 212)]).toEqual([0, 1]);
    expect([lost('innerWall', 245), lost('roomWall', 245)]).toEqual([1, 0]);
    expect(lost('innerWall', 245 - FLIGHT_KMH)).toBe(1);
    expect(lost('roomWall', 274)).toBe(1);
  });

  it('sweeps the slab clean at the strongest wind', () => {
    const reach = Math.hypot(HOUSE.lengthM, HOUSE.depthM) / 2;
    HOUSE_PIECES.forEach((piece) => {
      const [x, , z] = placeOf(piece, GUST_RANGE.max).at;
      expect(Math.hypot(x, z)).toBeGreaterThan(reach);
    });
  });

  it('is repaired when the slider goes back, without a jump on the way', () => {
    HOUSE_PIECES.forEach((piece) => {
      let before = placeOf(piece, GUST_RANGE.min);
      for (let gust = GUST_RANGE.min; gust <= GUST_RANGE.max; gust += 0.25) {
        const now = placeOf(piece, gust);
        expect(Math.hypot(...now.at.map((at, axis) => at - before.at[axis]))).toBeLessThan(2.6);
        expect(now.at[1]).toBeGreaterThan(0);
        before = now;
      }
      expect(placeOf(piece, QUIET_GUST_KMH).at).toEqual(piece.at);
    });
  });

  it('stands in the wind of a tornado that turns counter-clockwise behind it', () => {
    const { foot } = dayTornado(MOMENTS.debris);
    const [x, z] = counterclockwiseAt(HOUSE_AT, foot);
    const [windX, windZ] = towardsBearing(HOUSE_WIND_DEG);
    expect(x * windX + z * windZ).toBeGreaterThan(0.9);
    expect(Math.hypot(...WIND_IN_HOUSE)).toBeCloseTo(1, 9);
    expect(planDistance(HOUSE_AT, foot)).toBeGreaterThan(400);
  });

  it('knows what still stands', () => {
    expect([roofStands(180), roofStands(200)]).toEqual([true, false]);
    expect([farWallStands(195), farWallStands(200)]).toEqual([true, false]);
    expect([220, 245, 280].map(roomStandsAlone)).toEqual([false, true, false]);
  });
});
