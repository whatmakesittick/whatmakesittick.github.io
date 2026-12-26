import { describe, expect, it } from 'vitest';
import { NET_IDS, SHELL_IDS } from '../ids';
import type { NetId, Point, SatellitePick } from '../ids';
import {
  FIRST_PICK,
  LATITUDE_RANGE,
  NET_SIZES,
  ORBIT_SECONDS,
  SHELLS,
  meanInView,
  picksOf,
  satelliteAt,
  shellSize,
  smallestNet,
} from './constellation';
import { groundAngleRad } from './coverage';
import { BOAT_AT, READER_LON_E } from './layout';
import { ORBIT_HEIGHT_KM, directionOf, dot, elevationDeg, geographic } from './scale';

const EVERY_PICK = SHELL_IDS.flatMap(picksOf);
const LATITUDES = [0, 20, 40, 47, 53, 60, 70];
const COUNTED_AT_S = [0, 700, 1400, 2100, 2800, 3500, 4200, 4900];
const COUNTED_AT_LONS_E = [-170, -98, -35, 46, 118];
const SIGHT = Math.cos(groundAngleRad(ORBIT_HEIGHT_KM));

function countInView(place: Point, skySeconds: number): number {
  return EVERY_PICK.filter((pick) => dot(satelliteAt(pick, skySeconds), place) >= SIGHT).length;
}

function meanCount(latitude: number): number {
  const counts = COUNTED_AT_S.flatMap((seconds) =>
    COUNTED_AT_LONS_E.map((lonE) => countInView(geographic(latitude, lonE), seconds)),
  );
  return counts.reduce((sum, count) => sum + count, 0) / counts.length;
}

function expectMeans(net: NetId, expected: readonly number[], digits: number): void {
  LATITUDES.forEach((latitude, index) =>
    expect(meanInView(net, latitude)).toBeCloseTo(expected[index], digits),
  );
}

describe('constellation', () => {
  it('shares 9,810 satellites over four shells', () => {
    expect(SHELL_IDS.map(shellSize)).toEqual([4424, 3192, 864, 1330]);
    expect(NET_SIZES).toEqual({ one: 1, orbit: 79, shell: 4424, all: 9810 });
    expect(EVERY_PICK).toHaveLength(NET_SIZES.all);
  });

  it('knows the smallest net each satellite belongs to', () => {
    NET_IDS.forEach((net, rank) => {
      const inside = (pick: SatellitePick) => NET_IDS.indexOf(smallestNet(pick)) <= rank;
      expect(EVERY_PICK.filter(inside)).toHaveLength(NET_SIZES[net]);
    });
    expect(smallestNet(FIRST_PICK)).toBe('one');
  });

  it('circles the earth once in 94.1 minutes', () => {
    expect(ORBIT_SECONDS / 60).toBeCloseTo(94.1, 1);
    const [start, end] = [satelliteAt(FIRST_PICK, 0), satelliteAt(FIRST_PICK, ORBIT_SECONDS)];
    expect(dot(start, end)).toBeCloseTo(1);
  });

  it('never leaves the latitudes between its tilt north and south', () => {
    SHELL_IDS.forEach((shell) => {
      const highest = Math.max(...picksOf(shell).map((pick) => satelliteAt(pick, 0)[2]));
      const tilt = geographic(SHELLS[shell].tiltDeg, 0)[2];
      expect(highest).toBeLessThanOrEqual(tilt + 1e-9);
      expect(highest).toBeCloseTo(tilt, 2);
    });
  });

  it('puts the first satellite of the trip 56° above the horizon of the boat', () => {
    const boat = directionOf(BOAT_AT.ocean);
    expect(elevationDeg(satelliteAt(FIRST_PICK, 0), boat)).toBeCloseTo(55.7, 1);
    expect(countInView(boat, 0)).toBe(70);
    expect(READER_LON_E).toBe(BOAT_AT.ocean.lonE);
  });

  it('gives the mean number in view at each latitude', () => {
    expectMeans('all', [34.7, 38.9, 68, 71.2, 50.3, 18.6, 21.4], 1);
    expectMeans('shell', [15, 17, 27, 46, 39, 4, 0], 0);
    expectMeans('orbit', [0.28, 0.31, 0.48, 0.82, 0.7, 0.07, 0], 2);
    expect(meanInView('one', 40)).toBeCloseTo(meanInView('shell', 40) / NET_SIZES.shell);
  });

  it('agrees with the satellites counted one by one', () => {
    [0, 40, 47].forEach((latitude) => {
      const mean = meanInView('all', latitude);
      expect(Math.abs(meanCount(latitude) - mean) / mean).toBeLessThan(0.03);
    });
  });

  it('crowds the sky at 40° to 47° and thins it out near 61°', () => {
    const { min, max, step } = LATITUDE_RANGE;
    const latitudes = Array.from({ length: (max - min) / step + 1 }, (_, i) => min + i * step);
    const counts = latitudes.map((latitude) => meanInView('all', latitude));
    expect(counts.indexOf(Math.min(...counts))).toBe(61);
    expect(Math.min(...counts)).toBeCloseTo(15.5, 1);
    const fullest = counts.indexOf(Math.max(...counts));
    expect(fullest).toBeGreaterThanOrEqual(40);
    expect(fullest).toBeLessThanOrEqual(47);
  });
});
