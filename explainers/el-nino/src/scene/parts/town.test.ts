import { describe, expect, it } from 'vitest';
import { TOWN, townDistance } from '../geometry/town';
import { eastLandY, inlandAt } from '../geometry/eastLand';
import type { DrawnOcean } from '../drawnOcean';
import { TOWERS } from '../constants';
import { FAIR_CLOUDS, createHomes, placeLocalClouds } from './cloudHomes';

const STREET = 0.2;

describe('Piura', () => {
  it('stands on flat dry ground behind the shore', () => {
    const spots = [0, 1, 2, 3].map((turn) => [
      TOWN.x + STREET * Math.cos((turn * Math.PI) / 2),
      TOWN.z + STREET * Math.sin((turn * Math.PI) / 2),
    ]);
    spots.forEach(([x, z]) => {
      expect(inlandAt(x, z)).toBeGreaterThan(0);
      expect(eastLandY(x, z)).toBeCloseTo(TOWN.y, 2);
    });
  });

  it('has its storm behind it, not in front of it', () => {
    const homes = createHomes();
    placeLocalClouds(homes, { coastRain: 1, islandRain: 0 } as DrawnOcean);
    const storm = homes[TOWERS + FAIR_CLOUDS];
    expect(storm.shown).toBe(1);
    expect(storm.z).toBeLessThan(TOWN.z);
    expect(townDistance(storm.x, storm.z)).toBeGreaterThan(storm.foot + TOWN.flat);
  });
});
