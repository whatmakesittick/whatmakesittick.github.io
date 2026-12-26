import { describe, expect, it } from 'vitest';
import { runNow } from '@core/scene/pacing';
import type { DrawnOcean } from '../drawnOcean';
import { TOWERS } from '../constants';
import { HOMES, createHomes, placeTowers } from './cloudHomes';
import { cloudPuffs } from './cloudPuffs';
import { puffLights } from './puffLights';

const KEY = [-1, 0, 0] as const;

function stormsAt(stormsE: number, stormsShift: number): DrawnOcean {
  return { stormsE, stormsHalfWidth: 30, stormsTopKm: 15, stormsShift } as DrawnOcean;
}

describe('the clouds', () => {
  it('give every home its puffs and thin out with their share', () => {
    const puffs = cloudPuffs(1);
    expect(new Set(puffs.map(({ home }) => home)).size).toBe(HOMES);
    expect(cloudPuffs(0.5).length).toBeLessThan(puffs.length * 0.7);
  });

  it('are lit on the side of the sun', () => {
    const puffs = cloudPuffs(1);
    const lights = runNow(puffLights(puffs, KEY));
    expect(lights).toHaveLength(puffs.length);
    const side = (isSunny: boolean) => {
      const values = puffs.flatMap(({ at, home }, index) =>
        home < TOWERS && at[0] < -0.5 === isSunny && at[1] < 0.6 ? [lights[index].sun] : [],
      );
      return values.reduce((sum, value) => sum + value, 0) / values.length;
    };
    expect(side(true)).toBeGreaterThan(side(false) * 1.5);
  });

  it('travel east as one group', () => {
    const middleAt = (stormsE: number, shift: number) => {
      const homes = createHomes();
      placeTowers(homes, stormsAt(stormsE, shift));
      return homes.slice(0, TOWERS).reduce((sum, { x }) => sum + x / TOWERS, 0);
    };
    expect(middleAt(170, 0.5)).toBeGreaterThan(middleAt(132, 0));
    expect(middleAt(206, 1)).toBeGreaterThan(middleAt(170, 0.5));
  });
});
