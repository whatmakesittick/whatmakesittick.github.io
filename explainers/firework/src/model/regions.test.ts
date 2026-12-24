import { describe, expect, it } from 'vitest';
import { lerp } from '@core/math';
import type { RegionSpec } from '@core/scene/regions';
import { AREA_SHAPE_IDS, PACKING_IDS, REGION_IDS } from '../ids';
import type { AirId, PackingId, Point } from '../ids';
import { FUSE, climbSpeedAt, heightAt } from './flight';
import { OUTER, REAL_SIZE, SHELL, SHELL_ON_STAND, STAR_CUT_SCALE, starPlace } from './geometry';
import { longestBurn, starList } from './packing';
import { BURST_FROM, CYCLE_UNITS, burstAge, timingOf } from './phases';
import { burstReach, regionSpec } from './regions';
import type { RegionFrame } from './regions';
import { starPosition } from './starMotion';

const SAMPLES = 24;
const TOP = heightAt(FUSE.default);

function frame(overrides: Partial<RegionFrame> = {}): RegionFrame {
  return { shell: SHELL_ON_STAND, burstHeight: TOP, shape: 'tall', ...overrides };
}

function holds({ x, y }: RegionSpec, [atX, atY]: readonly number[], radius = 0): boolean {
  return (
    atX - radius >= x[0] && atX + radius <= x[1] && atY - radius >= y[0] && atY + radius <= y[1]
  );
}

function burstPoints(packing: PackingId, fuse: number, air: AirId): Point[] {
  const conditions = { shellSpeed: climbSpeedAt(fuse), air };
  return Array.from({ length: SAMPLES + 1 }, (_, index) => (index / SAMPLES) * 1.02).flatMap(
    (share) =>
      starList(packing).map((star): Point => {
        const [x, y, z] = starPosition(star, share * longestBurn(packing), conditions);
        return [x, y + heightAt(fuse), z];
      }),
  );
}

describe('regions', () => {
  it('has a box for every region and shape', () => {
    REGION_IDS.forEach((id) =>
      AREA_SHAPE_IDS.forEach((shape) => {
        const { x, y } = regionSpec(id, frame({ shape }));
        expect(x[1]).toBeGreaterThan(x[0]);
        expect(y[1]).toBeGreaterThan(y[0]);
      }),
    );
  });

  it('holds the whole burst to the end of a chapter', () => {
    const boxes = AREA_SHAPE_IDS.flatMap((shape) =>
      (['burst', 'starFrame'] as const).map((id) => regionSpec(id, frame({ shape }))),
    );
    burstPoints('ball', FUSE.default, 'on').forEach((point) =>
      boxes.forEach((box) => expect(holds(box, point)).toBe(true)),
    );
  });

  it('holds the burst in the view from the shore for every delay', () => {
    for (let fuse: number = FUSE.min; fuse <= FUSE.max; fuse += 0.5) {
      const box = regionSpec('path', frame());
      burstPoints('double', fuse, 'on').forEach((point) => expect(holds(box, point)).toBe(true));
    }
  });

  it('leaves room for the ball without air above the water', () => {
    const box = regionSpec('wideBurst', frame());
    burstPoints('ball', FUSE.default, 'off')
      .filter(([, y]) => y >= 0)
      .forEach((point) => expect(holds(box, point)).toBe(true));
  });

  it('holds the star that hangs beside the burst', () => {
    AREA_SHAPE_IDS.forEach((shape) => {
      const [starX, starY] = starPlace(shape);
      const starRadius = (OUTER.size / 2) * STAR_CUT_SCALE;
      const star = regionSpec('starFrame', frame({ shape }));
      expect(holds(star, [starX, starY + TOP], starRadius)).toBe(true);
    });
  });

  it('knows how far every pattern reaches, from the front and from the side', () => {
    const slack = (packing: PackingId) => {
      const { radius, y: middle } = burstReach(packing);
      const timing = timingOf({ fuse: FUSE.default, packing });
      const conditions = { shellSpeed: climbSpeedAt(FUSE.default), air: 'on' } as const;
      const farthest = Array.from({ length: SAMPLES + 1 }, (_, index) => {
        const phase = lerp(BURST_FROM, CYCLE_UNITS, index / SAMPLES);
        const age = burstAge(phase, timing) ?? 0;
        return starList(packing)
          .filter(({ burn }) => age <= burn)
          .map((star) => starPosition(star, age, conditions))
          .map(([x, y, z]) => Math.hypot(Math.max(Math.abs(x), Math.abs(z)), y - middle));
      });
      return radius - Math.max(...farthest.flat());
    };
    PACKING_IDS.forEach((packing) => expect(slack(packing)).toBeGreaterThanOrEqual(0));
    (['ball', 'double', 'ring', 'heart', 'smiley', 'star'] as const).forEach((packing) =>
      expect(slack(packing)).toBeLessThan(2),
    );
  });

  it('follows the shell in the tube and on the climb', () => {
    const shell: Point = [0, 640, 0];
    AREA_SHAPE_IDS.forEach((shape) => {
      expect(holds(regionSpec('tubeFrame', frame({ shape, shell })), shell, SHELL.radius)).toBe(
        true,
      );
    });
    const real = SHELL.radius * REAL_SIZE;
    expect(holds(regionSpec('rideFrame', frame({ shell: [0, 120, 0] })), [0, 120], real)).toBe(
      true,
    );
  });
});
