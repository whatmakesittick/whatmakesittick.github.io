import type { BufferGeometry } from 'three';
import { describe, expect, it } from 'vitest';
import { BEND, waterIn } from './plumbing';

const SHORT_LEG = 0.02;
const LONG_LEG = 0.1;
const SAME_HEIGHT = 1e-6;

function alongAtHeight(geometry: BufferGeometry, height: number): number[] {
  const position = geometry.getAttribute('position');
  const along = geometry.getAttribute('along');
  return Array.from({ length: position.count }, (_, index) => index)
    .filter((index) => Math.abs(position.getY(index) - height) < SAME_HEIGHT)
    .map((index) => along.getX(index));
}

describe('espresso plumbing', () => {
  it('spaces the flow stripes by distance on a run with a short and a long leg', () => {
    const water = waterIn([
      [
        [0, 0, 0],
        [SHORT_LEG, 0, 0],
        [SHORT_LEG, LONG_LEG, 0],
      ],
    ]);
    const [legStart] = alongAtHeight(water, BEND);
    const [legEnd] = alongAtHeight(water, LONG_LEG);
    expect(legStart).toBeGreaterThan(SHORT_LEG - BEND);
    expect(legEnd - legStart).toBeCloseTo(LONG_LEG - BEND, 6);
  });
});
