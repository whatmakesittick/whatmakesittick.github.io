import { describe, expect, it } from 'vitest';
import type { MapLine } from '../ids';
import { FLIGHT, aimedRun, secondsAt } from './clock';
import { NEIGHBOUR_PASSES, firstDayLine, mapAt, mapLine } from './map';
import { MOMENTS } from './moments';
import { REAL_PASS } from './moonPath';
import { EARTH_RADIUS_KM, MAP_KM, REGIONS } from './scale';

function insideBox(line: MapLine): boolean {
  const { x, z } = REGIONS.path.box;
  return line.every(([px, , pz]) => px >= x[0] && px <= x[1] && pz >= z[0] && pz <= z[1]);
}

describe('map', () => {
  it('starts and ends the real path at the Earth and runs it round the Moon', () => {
    const line = mapLine(REAL_PASS);
    const fromEarth = line.map((point) => Math.hypot(...point) * MAP_KM - EARTH_RADIUS_KM);
    expect(fromEarth[0]).toBeLessThan(400);
    expect(fromEarth[fromEarth.length - 1]).toBeCloseTo(122, 0);
    expect(Math.max(...line.map(([x]) => x))).toBeGreaterThan(mapAt(0, FLIGHT).moon[0]);
    expect(mapLine(REAL_PASS)).toBe(line);
  });

  it('fits into its view', () => {
    expect(insideBox(mapLine(REAL_PASS))).toBe(true);
    expect(insideBox(firstDayLine())).toBe(true);
  });

  it('keeps the Moon on the x axis and Orion on its line', () => {
    [62, 68, 72, 78].forEach((unit) => {
      const { orion, moon, chosen } = mapAt(secondsAt(unit, FLIGHT), FLIGHT);
      expect(moon[2]).toBeCloseTo(0, 9);
      const nearest = Math.min(...chosen.map(([x, , z]) => Math.hypot(x - orion[0], z - orion[2])));
      expect(nearest).toBeLessThan(4);
    });
  });

  it('knows the chosen path, its outcome and its neighbours', () => {
    const aimed = mapAt(MOMENTS.closest, aimedRun(3545));
    expect(aimed).toMatchObject({ pass: 3545, outcome: 'miss' });
    expect(aimed.chosen).not.toBe(aimed.real);
    expect(mapAt(MOMENTS.closest, FLIGHT)).toMatchObject({ pass: REAL_PASS, outcome: 'home' });
    expect(aimed.neighbours).toHaveLength(NEIGHBOUR_PASSES.length);
    expect(NEIGHBOUR_PASSES).not.toContain(REAL_PASS);
    expect(Math.hypot(...aimed.sun)).toBeCloseTo(1, 9);
  });
});
