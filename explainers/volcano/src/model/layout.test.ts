import { describe, expect, it } from 'vitest';
import type { Point } from '../ids';
import {
  BLOCK,
  COLUMN_AT,
  CRATER,
  CUT_Z,
  FEEDER,
  LIFT_SOURCE,
  MAIN,
  MANTLE_ARROW,
  PIT,
  TOWER,
  UEKAHUNA,
  UPPER,
  VENTS,
} from './layout';
import type { Body } from './layout';
import { PIPE, pipePoint } from './pipe';
import { elevationOf, placeOf } from './scale';

function depthSpanKm({ center, soaked }: Body): readonly [top: number, bottom: number] {
  return [-(center[1] + soaked[1]) / 10, -(center[1] - soaked[1]) / 10];
}

function isInside({ center, soaked }: Body, point: Point): boolean {
  return Math.hypot(...point.map((at, axis) => (at - center[axis]) / soaked[axis])) < 1;
}

describe('layout', () => {
  it('stands the vents at the south-west edge of the crater, the south one at the origin', () => {
    expect(VENTS.south).toEqual([0, 0, 0]);
    expect(VENTS.north[2]).toBeLessThan(VENTS.south[2]);
    expect(CRATER.x).toBeGreaterThan(VENTS.north[0]);
    expect(CRATER.x - CRATER.halfX).toBeLessThan(0);
  });

  it('keeps the measured heights', () => {
    expect(elevationOf(UEKAHUNA[1])).toBeCloseTo(1247, 6);
    expect(elevationOf(PIT.bottomY)).toBeCloseTo(517, 6);
    expect(elevationOf(CRATER.floorY)).toBeCloseTo(990, 6);
    const [x, , z] = placeOf(19.4211, -155.287, 1247);
    expect(Math.hypot(x - UEKAHUNA[0], z - UEKAHUNA[2])).toBeLessThan(1);
  });

  it('puts the reservoirs at the depths of the facts sheet', () => {
    expect(depthSpanKm(UPPER)).toEqual([1, 2]);
    expect(depthSpanKm(MAIN)).toEqual([3, 5]);
  });

  it('cuts both reservoirs and their liquid cores open', () => {
    [UPPER, MAIN].forEach(({ center, soaked, core }) => {
      expect(Math.abs(CUT_Z - center[2])).toBeLessThan(core[2]);
      core.forEach((half, axis) => expect(half).toBeLessThan(soaked[axis]));
    });
  });

  it('joins the pipe, the feeder and the arrow to the reservoirs', () => {
    expect(isInside(UPPER, pipePoint(PIPE.endM))).toBe(true);
    expect(isInside(UPPER, FEEDER.to)).toBe(true);
    expect(isInside(MAIN, FEEDER.from)).toBe(true);
    expect(MANTLE_ARROW.from[1]).toBe(BLOCK.bottom);
    expect(MANTLE_ARROW.to[1]).toBeLessThan(MAIN.center[1] - MAIN.soaked[1]);
  });

  it('keeps everything on the part of the block that stays when it is cut', () => {
    [VENTS.north, UEKAHUNA, TOWER.at, COLUMN_AT, LIFT_SOURCE].forEach(([x, , z]) => {
      expect(z).toBeLessThan(CUT_Z);
      expect(z).toBeGreaterThan(BLOCK.north);
      expect(x).toBeGreaterThan(BLOCK.west);
      expect(x).toBeLessThan(BLOCK.east);
    });
  });
});
