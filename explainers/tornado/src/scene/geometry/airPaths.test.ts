import { describe, expect, it } from 'vitest';
import { MATURE } from '../parts/skyState';
import { TOWER } from '../parts/stormShape';
import { airPaths } from './airPaths';
import type { Streams } from './airFamily';
import type { AirPaths } from './airPaths';
import { coolSideM } from './front';

type Spot = readonly number[];

function pathsOf({ rows, points, places, kinds }: AirPaths, kind: Streams): Spot[][] {
  return Array.from({ length: rows }, (_, row) =>
    Array.from({ length: points }, (__, point) => {
      const at = (row * points + point) * 4;
      return [...places.slice(at, at + 3)];
    }),
  ).filter((_, row) => kinds[row] === kind);
}

describe('airPaths', () => {
  const paths = airPaths(MATURE.storm);

  it('lifts the warm air from the ground to the anvil and carries it downwind', () => {
    const rising = pathsOf(paths, 'warm').filter(
      ([start]) => Math.hypot(start[0], start[2]) > 9000,
    );
    const arrived = rising.filter((path) => path[path.length - 1][1] > 9000);
    expect(arrived.length).toBeGreaterThan(rising.length * 0.8);
    arrived.forEach((path) => {
      expect(path[0][1]).toBeLessThan(1200);
      expect(path[path.length - 1][0]).toBeGreaterThan(TOWER.from[0]);
    });
  });

  it('turns the rising air counterclockwise seen from above', () => {
    const turns = pathsOf(paths, 'warm').map((path) =>
      path.slice(1).reduce((sum, [x, y, z], index) => {
        const [fromX, , fromZ] = path[index];
        const [east, south] = [fromX - TOWER.from[0], fromZ - TOWER.from[1]];
        const inside = y > 1500 && y < 7000 ? 1 : 0;
        return sum + inside * (south * (x - fromX) - east * (z - fromZ));
      }, 0),
    );
    expect(turns.reduce((sum, turn) => sum + turn, 0)).toBeGreaterThan(0);
  });

  it('lets the cool air sink', () => {
    pathsOf(paths, 'cool').forEach((path) =>
      expect(Math.min(...path.map(([, y]) => y))).toBeLessThan(path[0][1] - 900),
    );
  });
});

describe('the air round the ring', () => {
  const paths = airPaths(MATURE.storm, 'ring');
  const last = (path: Spot[]) => path[path.length - 1];

  it('keeps the kinds of the rows, so that the ribbons can change over', () => {
    expect(paths.kinds).toEqual(airPaths(MATURE.storm).kinds);
  });

  it('lifts the warm air straight above the middle of the ring', () => {
    pathsOf(paths, 'warm').forEach((path) => {
      path
        .filter(([, y]) => y > 500 && y < 1300)
        .forEach(([x, , z]) => expect(Math.hypot(x, z)).toBeLessThan(700));
      expect(last(path)[1]).toBeGreaterThan(1000);
    });
  });

  it('keeps the cool air off the warm side', () => {
    pathsOf(paths, 'cool').forEach((path) =>
      path
        .filter(([x, , z]) => Math.hypot(x, z) > 900)
        .forEach(([x, , z]) => expect(coolSideM(x, z)).toBeGreaterThan(-120)),
    );
  });
});
