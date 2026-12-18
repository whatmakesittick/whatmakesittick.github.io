import { describe, expect, it } from 'vitest';
import type { Point, StationId } from '../ids';
import { STATION_IDS } from '../ids';
import {
  BATTERY_PACKS,
  GEAR_SEGMENTS,
  GROUND_Y,
  STATIONS,
  discAt,
  discSamples,
  distanceToDisc,
  hoverHubs,
  hubAt,
  insideFuselage,
  insideNacelle,
  insideSegment,
  insideVTail,
  insideWing,
  podSegment,
  wingChordY,
} from './layout';
import { YAW_TRIM_DEG, YAW_TRIM_STATIONS } from './thrust';
import { PROPELLER_RADIUS_M } from './scale';

const AIRFRAME_MARGIN_M = 0.1;
const DISC_GAP_M = 0.25;
const RINGS = 6;
const SPOKES = 48;
const STEP_DEG = 5;
const CENTROID_TOLERANCE_M = 0.001;
const TILTS = Array.from({ length: 90 / STEP_DEG + 1 }, (_, i) => i * STEP_DEG);

type Tilts = Readonly<Record<StationId, number>>;

function uniform(tilt: number, trimSign: number): Tilts {
  return Object.fromEntries(
    STATION_IDS.map((id) => [id, tilt + (YAW_TRIM_STATIONS[id] ?? 0) * YAW_TRIM_DEG * trimSign]),
  ) as Tilts;
}

function collision(point: Point, own: StationId, tilts: Tilts): string | null {
  if (insideFuselage(point, AIRFRAME_MARGIN_M)) return 'fuselage';
  if (insideWing(point, AIRFRAME_MARGIN_M)) return 'wing';
  if (insideVTail(point, AIRFRAME_MARGIN_M)) return 'vTail';
  if (([-1, 1] as const).some((side) => insideNacelle(point, side, AIRFRAME_MARGIN_M))) {
    return 'nacelle';
  }
  if (GEAR_SEGMENTS.some((segment) => insideSegment(point, segment, AIRFRAME_MARGIN_M)))
    return 'gear';
  const pod = STATION_IDS.find(
    (id) => id !== own && insideSegment(point, podSegment(id, tilts[id]), AIRFRAME_MARGIN_M),
  );
  return pod ? `pod ${pod}` : null;
}

function problems(tilts: Tilts): string[] {
  const found: string[] = [];
  STATION_IDS.forEach((id) => {
    const disc = discAt(id, tilts[id]);
    const samples = discSamples(disc, RINGS, SPOKES);
    const hit = samples.map((point) => collision(point, id, tilts)).find(Boolean);
    if (hit) found.push(`disc ${id} at ${tilts[id]}° hits ${hit}`);
    STATION_IDS.filter((other) => other > id).forEach((other) => {
      const gap = Math.min(
        ...samples.map((point) => distanceToDisc(point, discAt(other, tilts[other]))),
      );
      if (gap < DISC_GAP_M) found.push(`discs ${id} and ${other} ${gap.toFixed(2)} m apart`);
    });
  });
  return found;
}

describe('layout', () => {
  it('spans about 14 m over the discs and 7.5 m long in hover', () => {
    const tip = hubAt(4, 90)[2] + PROPELLER_RADIUS_M;
    expect(2 * tip).toBeCloseTo(14.05, 2);
    const length = hubAt(3, 90)[0] - hubAt(6, 90)[0] + 2 * PROPELLER_RADIUS_M;
    expect(length).toBeCloseTo(7.55, 2);
  });

  it('balances equal hover thrust about the centre of mass', () => {
    const hubs = hoverHubs();
    const centroid = STATION_IDS.reduce((sum, id) => sum + hubs[id][0], 0) / STATION_IDS.length;
    expect(Math.abs(centroid)).toBeLessThan(CENTROID_TOLERANCE_M);
  });

  it('puts the hover discs at three heights, tail highest, inboard lowest', () => {
    const [inboard, tip, tail] = [hubAt(3, 90)[1], hubAt(4, 90)[1], hubAt(6, 90)[1]];
    expect(tip).toBeGreaterThan(inboard + 0.3);
    expect(tail).toBeGreaterThan(tip + 0.3);
  });

  it('orders the cruise hubs tail, inboard, tip from the top', () => {
    const [inboard, tip, tail] = [hubAt(3, 0)[1], hubAt(4, 0)[1], hubAt(6, 0)[1]];
    expect(tail).toBeGreaterThan(inboard);
    expect(inboard).toBeGreaterThan(tip);
  });

  it('stands 3.93 m tall on the gear with pods up, to the tail spinner', () => {
    expect(hubAt(6, 90)[1] + 0.22 - GROUND_Y).toBeCloseTo(3.92, 2);
  });

  it('rises from the roof to the inboard nacelle and runs out slightly down', () => {
    expect(wingChordY(2.31)).toBeGreaterThan(wingChordY(0.66) + 0.3);
    expect(wingChordY(5.285)).toBeLessThan(wingChordY(2.31));
    expect(wingChordY(5.285)).toBeGreaterThan(wingChordY(2.31) - 0.15);
  });

  it('keeps mirror stations mirrored', () => {
    (
      [
        [1, 4],
        [2, 3],
        [5, 6],
      ] as const
    ).forEach(([left, right]) => {
      const a = hubAt(left, 45);
      const b = hubAt(right, 45);
      expect(a[2]).toBeCloseTo(-b[2], 9);
      expect(a[0]).toBeCloseTo(b[0], 9);
      expect(STATIONS[left].side).toBe(-1);
    });
  });

  it('detects points inside each solid and leaves open air alone', () => {
    expect(insideFuselage([0, 0, 0], 0)).toBe(true);
    expect(insideWing([0.7, wingChordY(1), 1], 0)).toBe(true);
    expect(insideVTail([-2.9, 0.3 + 0.88 * Math.tan((37 * Math.PI) / 180), 1], 0)).toBe(true);
    expect(insideNacelle([1, 1, -2.31], -1, 0)).toBe(true);
    expect(insideSegment([0.15, 0.94, 5.575], podSegment(4, 0), 0)).toBe(true);
    expect(collision([0.7, wingChordY(1), 1], 3, uniform(0, 0))).toBe('wing');
    expect(distanceToDisc(hubAt(3, 0), discAt(3, 0))).toBe(0);
    expect(insideFuselage([0, 3, 0], AIRFRAME_MARGIN_M)).toBe(false);
  });

  it('keeps the batteries inside the wing', () => {
    BATTERY_PACKS.forEach(({ from, to }) => {
      [from, to].forEach((point) => expect(insideWing(point, 0.05)).toBe(true));
    });
  });

  it.each(TILTS)('clears every disc with all six at %i° and the yaw trim either way', (tilt) => {
    expect(problems(uniform(tilt, 1))).toEqual([]);
    expect(problems(uniform(tilt, -1))).toEqual([]);
  });

  it.each(TILTS)('clears every disc with one station at %i° and the rest at 0 or 90', (tilt) => {
    const found = STATION_IDS.flatMap((id) =>
      [0, 90].flatMap((rest) => {
        const tilts = { ...uniform(rest, 0), [id]: tilt } as Tilts;
        return problems(tilts);
      }),
    );
    expect(found).toEqual([]);
  });
});
