import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import type { CameraPose } from '@core/scene/frameBox';
import { glidePath, panAndZoom } from './glide';

function pose(target: readonly number[], way: readonly number[], distance: number): CameraPose {
  const at = new Vector3(...target);
  const position = new Vector3(...way).setLength(distance).add(at);
  return { target: at, position };
}

const STATION = pose([-10, -12, 1], [-0.66, 0.5, -0.47], 110);
const BOX = pose([0.7, -0.5, -9.6], [0.8, 0.42, 0.42], 6);
const WALL = pose([7.6, -4.4, -0.6], [-0.25, 0.5, -0.83], 12);

function reach({ position, target }: CameraPose): number {
  return position.distanceTo(target);
}

describe('camera glide', () => {
  it.each([
    ['the station to the box', STATION, BOX],
    ['the box to the station', BOX, STATION],
    ['the wall to the box', WALL, BOX],
    ['the box to itself', BOX, BOX],
  ])('starts and ends exactly on the poses from %s', (_, from, to) => {
    const path = glidePath(from, to);
    expect(path(0).position.distanceTo(from.position)).toBeCloseTo(0, 5);
    expect(path(1).position.distanceTo(to.position)).toBeCloseTo(0, 5);
    expect(path(1).target.distanceTo(to.target)).toBeCloseTo(0, 5);
  });

  it('turns towards the box first and dives after', () => {
    const path = glidePath(STATION, BOX);
    const half = path(0.5);
    expect(half.target.distanceTo(BOX.target)).toBeLessThan(
      0.15 * STATION.target.distanceTo(BOX.target),
    );
    expect(reach(half)).toBeGreaterThan(3 * reach(BOX));
  });

  it('comes closer by the same factor in each moment of the dive', () => {
    const { distance: a } = panAndZoom(110, 6, 18)(0.6);
    const { distance: b } = panAndZoom(110, 6, 18)(0.75);
    const { distance: c } = panAndZoom(110, 6, 18)(0.9);
    expect(a / b).toBeCloseTo(b / c, 1);
  });

  it('pulls back between two places close by, and passes over the truss', () => {
    const path = glidePath(WALL, BOX);
    const middle = path(0.4);
    expect(reach(middle)).toBeGreaterThan(reach(WALL));
    for (let share = 0; share <= 1; share += 0.05) {
      const { x, y } = path(share).position;
      const insideTruss = Math.abs(x) < 1.5 && Math.abs(y) < 2.5;
      expect(insideTruss, `share ${share}`).toBe(false);
    }
  });

  it('never whips round, however far it turns', () => {
    const path = glidePath(STATION, BOX);
    const moments = 100;
    const ways = Array.from({ length: moments + 1 }, (_, index) => {
      const { position, target } = path(index / moments);
      return position.clone().sub(target);
    });
    const whole = ways[0].angleTo(ways[moments]);
    ways
      .slice(1)
      .forEach((way, index) =>
        expect(way.angleTo(ways[index])).toBeLessThan((3 * whole) / moments),
      );
  });

  it('stays upright when the reader looked from straight above', () => {
    const above = pose([0, 0, 0], [0.01, 1, 0], 60);
    const path = glidePath(above, BOX);
    for (let share = 0; share <= 1; share += 0.05) {
      const { position, target } = path(share);
      const way = position.clone().sub(target);
      expect(way.y).toBeGreaterThan(0);
      expect(Math.hypot(way.x, way.z)).toBeGreaterThan(0);
    }
  });

  it('only turns and zooms when the target stays', () => {
    const path = glidePath(pose([0, 0, 0], [1, 0.2, 0], 10), pose([0, 0, 0], [0, 0.2, 1], 40));
    expect(path(0.5).target.length()).toBe(0);
    expect(reach(path(0.5))).toBeCloseTo(20);
  });
});
