import { describe, expect, it } from 'vitest';
import { runNow } from '@core/scene/pacing';
import { CABIN, CLEAR_ICE, NOISE_TILE, TRIPOD } from '../constants';
import { forest } from '../parts/trees';
import { noiseTile } from './noise';
import { flatAt, landGeometry, reliefOf } from './relief';

const noise = runNow(noiseTile(1));
const relief = reliefOf(noise);

describe('the noise', () => {
  it('repeats without a seam', () => {
    expect(noise.at(3.3, 7.7)).toBeCloseTo(noise.at(3.3 + NOISE_TILE, 7.7 - NOISE_TILE));
  });
});

describe('the land', () => {
  it('puts the cabin on the shore and clear ice on the lake', () => {
    expect(relief.inland(...flatAt(CABIN))).toBeGreaterThan(0);
    CLEAR_ICE.forEach((spot) => expect(relief.inland(...flatAt(spot))).toBeLessThan(0));
  });

  it('stays flat where the lake is and low everywhere', () => {
    CLEAR_ICE.forEach((spot) => expect(Math.abs(relief.height(...flatAt(spot)))).toBeLessThan(0.1));
    expect(Math.abs(relief.height(...flatAt(TRIPOD)))).toBeLessThan(0.3);
  });

  it('grows trees on land only', () => {
    const trees = forest(relief);
    expect(trees.length).toBeGreaterThan(300);
    trees.forEach((tree) => expect(relief.inland(...flatAt(tree))).toBeGreaterThan(0));
  });

  it('turns every face up', () => {
    const geometry = runNow(landGeometry(relief, true));
    const index = geometry.getIndex()?.array ?? [];
    const places = geometry.getAttribute('position');
    let lowest = Infinity;
    for (let face = 0; face < index.length; face += 3) {
      const [a, b, c] = [index[face], index[face + 1], index[face + 2]];
      const [bx, bz] = [places.getX(b) - places.getX(a), places.getZ(b) - places.getZ(a)];
      const [cx, cz] = [places.getX(c) - places.getX(a), places.getZ(c) - places.getZ(a)];
      lowest = Math.min(lowest, bz * cx - bx * cz);
    }
    expect(lowest).toBeGreaterThan(0);
    geometry.dispose();
  });
});
