import { deflateSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { readPackedGrid, sideOfGrid, stepsOfGrid } from './packedGrid';

const STEPS = [0, 50, 100, 50, 100, 150, 100, 150, 200];
const SURPRISES = [0, 50, 50, 50, 0, 0, 50, 0, 0];

function halvesOf(surprises: readonly number[]): number[] {
  const folded = surprises.map((step) => (step < 0 ? -2 * step - 1 : 2 * step));
  return [...folded.map((step) => step & 255), ...folded.map((step) => step >> 8)];
}

describe('stepsOfGrid', () => {
  it('adds up what each place differs from its neighbours to the north and west', () => {
    expect([...stepsOfGrid(Uint8Array.from(halvesOf(SURPRISES)))]).toEqual(STEPS);
  });

  it('reads falls and steps of more than a byte', () => {
    expect([...stepsOfGrid(Uint8Array.from(halvesOf([1900, -1200, -700, 3])))]).toEqual([
      1900, 700, 1200, 3,
    ]);
  });
});

describe('readPackedGrid', () => {
  it('unpacks what the scripts deflate', async () => {
    const packed = deflateSync(Uint8Array.from(halvesOf(SURPRISES))).toString('base64');
    expect([...(await readPackedGrid(packed))]).toEqual(STEPS);
  });
});

describe('sideOfGrid', () => {
  it('refuses a grid that is not square', () => {
    expect(sideOfGrid(9)).toBe(3);
    expect(() => sideOfGrid(8)).toThrow('square');
  });
});
