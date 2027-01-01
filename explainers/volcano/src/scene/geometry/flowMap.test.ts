import { describe, expect, it } from 'vitest';
import { runNow } from '@core/scene/pacing';
import { VENTS } from '../../model';
import { flowMap, placeOfCell } from './flowMap';
import { coarseGround } from './summitGround';
import { SUMMIT_SMALL } from './summitSmall';

const { arrival, streams, wayX, wayZ, open } = runNow(flowMap(coarseGround(SUMMIT_SMALL).groundAt));
const CELLS = Array.from(arrival, (_, cell) => cell);
const NEAR = 1.5;

function fromVents(cell: number): number {
  const [x, z] = placeOfCell(cell);
  return Math.min(
    ...Object.values(VENTS).map(([east, , south]) => Math.hypot(x - east, z - south)),
  );
}

function mean(values: readonly number[]): number {
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

describe('the way of the lava', () => {
  it('starts at the vents and covers their surroundings first', () => {
    const near = CELLS.filter((cell) => open[cell] && fromVents(cell) < NEAR);
    const far = CELLS.filter((cell) => open[cell] && fromVents(cell) > NEAR * 6);
    expect(mean(near.map((cell) => arrival[cell]))).toBeLessThan(0.1);
    expect(mean(far.map((cell) => arrival[cell]))).toBeGreaterThan(0.4);
  });

  it('gathers in a few channels', () => {
    const covered = CELLS.filter((cell) => arrival[cell] < 1);
    const full = covered.filter((cell) => streams[cell] > 0.5);
    expect(full.length).toBeGreaterThan(0);
    expect(full.length / covered.length).toBeLessThan(0.12);
  });

  it('gives every cell a direction, or none', () => {
    CELLS.forEach((cell) =>
      expect(Math.hypot(wayX[cell], wayZ[cell])).toBeLessThanOrEqual(1 + 1e-5),
    );
  });
});
