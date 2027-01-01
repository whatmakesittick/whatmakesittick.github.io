import { deflateSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { VENTS } from '../../model/layout';
import { coarseGround, fineGround, loadSummit, stepsOf } from './summitGround';
import type { SummitBox, SummitData } from './summitGround';
import { SUMMIT_SMALL } from './summitSmall';

const BOX: SummitBox = { westM: 100, eastM: 200, northM: 200, southM: 100 };
const FAR_BOX: SummitBox = { westM: 3000, eastM: 6000, northM: 6000, southM: 3000 };
const SCALE = { box: BOX, lowestM: 1000, highestM: 1200, levels: 201 };
const STEPS = [0, 50, 100, 50, 100, 150, 100, 150, 200];
const SURPRISES = [0, 50, 50, 50, 0, 0, 50, 0, 0];

function base64Of(bytes: readonly number[]): string {
  return btoa(String.fromCharCode(...bytes));
}

function halvesOf(surprises: readonly number[]): number[] {
  const folded = surprises.map((step) => (step < 0 ? -2 * step - 1 : 2 * step));
  return [...folded.map((step) => step & 255), ...folded.map((step) => step >> 8)];
}

describe('stepsOf', () => {
  it('adds up what each place differs from its neighbours to the north and west', () => {
    expect([...stepsOf(Uint8Array.from(halvesOf(SURPRISES)))]).toEqual(STEPS);
  });

  it('reads falls and steps of more than a byte', () => {
    expect([...stepsOf(Uint8Array.from(halvesOf([1900, -1200, -700, 3])))]).toEqual([
      1900, 700, 1200, 3,
    ]);
  });
});

describe('fineGround', () => {
  const ground = fineGround(SCALE, Int32Array.from(STEPS), null);

  it('reads rows from north to south and columns from west to east', () => {
    const { groundAt, columns, rows } = ground;
    expect([columns, rows]).toEqual([3, 3]);
    expect(groundAt(-0.5, -1.5)).toBeCloseTo(-1, 6);
    expect(groundAt(1.5, -1.5)).toBeCloseTo(0, 6);
    expect(groundAt(-0.5, 0.5)).toBeCloseTo(0, 6);
    expect(groundAt(1.5, 0.5)).toBeCloseTo(1, 6);
  });

  it('runs straight between the samples and holds the edge', () => {
    expect(ground.groundAt(0, -1.5)).toBeCloseTo(-0.75, 6);
    expect(ground.groundAt(-9, -9)).toBeCloseTo(-1, 6);
    expect(ground.groundAt(9, 9)).toBeCloseTo(1, 6);
  });
});

describe('coarseGround', () => {
  const small = { box: FAR_BOX, lowestM: 1000, highestM: 1255 };

  it('reads one byte for each place and settles at the vents', () => {
    const ground = coarseGround({ ...small, heights: base64Of(Array(9).fill(150)) });
    expect(ground.colours).toBeNull();
    expect(ground.groundAt(30, -30)).toBeCloseTo(0.5, 6);
    expect(ground.groundAt(0, 0)).toBe(0);
    expect(ground.groundAt(0.5, -1.5)).toBe(0);
  });

  it('refuses a grid that is not square', () => {
    expect(() => coarseGround({ ...small, heights: base64Of([1, 2, 3]) })).toThrow('square');
  });

  it('knows the summit before the fine data arrives', () => {
    const { groundAt, columns } = coarseGround(SUMMIT_SMALL);
    expect(columns).toBe(41);
    expect(groundAt(12, -5)).toBeCloseTo(-1.1, 0);
    expect(groundAt(4.5, -19)).toBeGreaterThan(0.8);
  });
});

describe('loadSummit', () => {
  const colours = {} as ImageBitmap;

  it('hands over the height function and the colours', async () => {
    const heights = deflateSync(Uint8Array.from(halvesOf(SURPRISES))).toString('base64');
    const data: SummitData = { ...SCALE, heights, colours: btoa('colours') };
    const read: string[] = [];
    const ground = await loadSummit(
      () => Promise.resolve(data),
      async (webp) => {
        read.push(await webp.text(), webp.type);
        return colours;
      },
    );
    expect(read).toEqual(['colours', 'image/webp']);
    expect(ground.colours).toBe(colours);
    expect(ground.groundAt(0.5, -0.5)).toBeCloseTo(0, 6);
  });

  it('puts the real vents at the height where the fountains start', async () => {
    const { groundAt, columns } = await loadSummit(undefined, () => Promise.resolve(colours));
    expect(columns).toBe(512);
    Object.values(VENTS).forEach(([x, y, z]) => expect(groundAt(x, z)).toBeCloseTo(y, 1));
    expect(groundAt(12, -5)).toBeCloseTo(-1.1, 0);
  });
});
