import { describe, expect, it } from 'vitest';
import { ROUTE_IDS } from '../ids';
import type { Leg, Point, RouteId } from '../ids';
import { SKY_RANGE } from './schedule';
import { FIBRE_KM, WAITS_MS, readPath } from './path';

const SKY_STEPS = Array.from(
  { length: (SKY_RANGE.max - SKY_RANGE.min) / SKY_RANGE.step + 1 },
  (_, step) => SKY_RANGE.min + step * SKY_RANGE.step,
);

const OCEAN_SPANS = {
  send: [0, 7.5],
  up: [7.5, 9.41],
  space: [9.41, 16.71],
  down: [16.71, 20.58],
  london: [20.58, 32.96],
  back: [32.96, 50.04],
};

const NEAR_SPANS = {
  send: [0, 7.5],
  up: [7.5, 9.38],
  space: [9.38, 9.88],
  down: [9.88, 13.53],
  london: [13.53, 25.91],
  back: [25.91, 35.94],
};

const OCEAN_LEGS_MS = [
  7.5, 1.91, 0.5, 3.63, 0.5, 2.17, 0.5, 2.38, 1.5, 2.94, 6.5, 2.94, 4.5, 2.38, 0.5, 2.17, 0.5, 3.63,
  0.5, 1.91, 1,
];

const SKY_TABLE = [
  { sky: 0, elevation: 56, distance: 572, total: 50 },
  { sky: 15, elevation: 76, distance: 493, total: 52.5 },
  { sky: 30, elevation: 85, distance: 482, total: 52 },
  { sky: 60, elevation: 64, distance: 531, total: 51.8 },
  { sky: 75, elevation: 53, distance: 586, total: 50 },
  { sky: 90, elevation: 79, distance: 488, total: 52.4 },
  { sky: 150, elevation: 70, distance: 509, total: 52.9 },
  { sky: 210, elevation: 59, distance: 555, total: 50.7 },
  { sky: 225, elevation: 73, distance: 501, total: 53.2 },
  { sky: 240, elevation: 84, distance: 482, total: 52.6 },
];

function waitedMs(route: RouteId, sky: number): number {
  const waits = readPath(route, sky).legs.filter(({ kind }) => kind === 'wait');
  return waits.reduce((sum, { ms }) => sum + ms, 0);
}

function nameOf({ kind, where }: Leg): string {
  return `${kind} ${where}`;
}

function expectPoint(point: Point | undefined, expected: Point): void {
  expected.forEach((value, axis) => expect(point?.[axis]).toBeCloseTo(value, 2));
}

describe('path', () => {
  it('takes 50 ms from the ocean and back, 26 of them light', () => {
    const path = readPath('ocean', 0);
    expect(path.totalMs).toBeCloseTo(50.04);
    expect(path.lightMs).toBeCloseTo(26.04);
    expect(path.totalKm).toBeCloseTo(7246, 0);
  });

  it('takes 36 ms near ireland, 14 of them light', () => {
    const path = readPath('near', 0);
    expect(path.totalMs).toBeCloseTo(35.94);
    expect(path.lightMs).toBeCloseTo(13.94);
    expect(path.totalKm).toBeCloseTo(3617, 0);
    expect(path.upKm).toBeCloseTo(564.8, 1);
  });

  it.each([
    ['ocean', OCEAN_SPANS],
    ['near', NEAR_SPANS],
  ] as const)('splits the time of the %s route into the six phases', (route, spans) => {
    Object.entries(readPath(route, 0).spansMs).forEach(([phase, [start, end]]) => {
      const [from, to] = spans[phase as keyof typeof spans];
      expect(start).toBeCloseTo(from);
      expect(end).toBeCloseTo(to);
    });
  });

  it('goes through 21 legs over the ocean', () => {
    const { legs } = readPath('ocean', 0);
    expect(legs).toHaveLength(OCEAN_LEGS_MS.length);
    legs.forEach(({ ms }, index) => expect(ms).toBeCloseTo(OCEAN_LEGS_MS[index]));
    expect(legs[7].km).toBeCloseTo(712.7, 1);
    expect([legs[1], legs[3], legs[5]].map(({ km }) => km)).toEqual([
      expect.closeTo(571.9, 1),
      expect.closeTo(1088.6, 1),
      expect.closeTo(650, 1),
    ]);
  });

  it('comes home over the same nodes in the other order', () => {
    ROUTE_IDS.forEach((route) => {
      const { legs } = readPath(route, 0);
      const moving = legs.filter(({ kind }) => kind !== 'wait');
      const back = moving.slice(moving.length / 2).reverse();
      back.forEach(({ from, to, km }, index) => {
        expect(moving[index]).toMatchObject({ from: to, to: from });
        expect(moving[index].km).toBeCloseTo(km);
      });
    });
  });

  it('uses no laser and one satellite near ireland', () => {
    expect(readPath('near', 0).legs.map(nameOf)).toEqual([
      'wait dish',
      'radio up',
      'wait satellite',
      'radio down',
      'wait station',
      'fibre cable',
      'wait server',
      'fibre cable',
      'wait station',
      'radio up',
      'wait satellite',
      'radio down',
      'wait dish',
    ]);
    const { points, satellites } = readPath('near', 0);
    expect(satellites).toHaveLength(1);
    expect(Object.keys(points).sort()).toEqual(['boat', 'first', 'london', 'station']);
    expectPoint(points.first, [0.4, 4.73, -3.06]);
  });

  it('starts the answer when the server is done', () => {
    ROUTE_IDS.forEach((route) => {
      const { legs } = readPath(route, 0);
      const server = legs.findIndex(({ where }) => where === 'server');
      legs.forEach(({ answer }, index) => expect(answer).toBe(index > server));
    });
  });

  it('waits 24 ms over the ocean and 22 ms near ireland, under every sky', () => {
    SKY_STEPS.forEach((sky) => {
      expect(waitedMs('ocean', sky)).toBeCloseTo(24);
      expect(waitedMs('near', sky)).toBeCloseTo(22);
    });
    expect(FIBRE_KM).toBe(600);
    expect(WAITS_MS.server).toBe(6.5);
  });

  it('puts the satellites where the spec has them', () => {
    const { points } = readPath('ocean', 0);
    expectPoint(points.boat, [0, 0, 0]);
    expectPoint(points.first, [2.28, 4.72, -2.28]);
    expectPoint(points.relay, [10.82, 3.35, -8.89]);
    expectPoint(points.last, [14.5, 1.77, -14]);
  });

  it.each(SKY_TABLE)('reads the sky at $sky s', (row) => {
    const path = readPath('ocean', row.sky);
    expect(path.elevationDeg).toBeCloseTo(row.elevation, 0);
    expect(path.upKm).toBeCloseTo(row.distance, 0);
    expect(path.totalMs).toBeCloseTo(row.total, 1);
  });

  it('keeps every trip between its shortest and its longest', () => {
    const ocean = SKY_STEPS.map((sky) => readPath('ocean', sky));
    const near = SKY_STEPS.map((sky) => readPath('near', sky));
    expect(Math.min(...ocean.map(({ totalKm }) => totalKm))).toBeCloseTo(7219, 0);
    expect(Math.max(...ocean.map(({ totalKm }) => totalKm))).toBeCloseTo(8192, 0);
    expect(Math.min(...near.map(({ totalMs }) => totalMs))).toBeCloseTo(35.3, 1);
    expect(Math.max(...near.map(({ totalMs }) => totalMs))).toBeCloseTo(35.9, 1);
  });
});
