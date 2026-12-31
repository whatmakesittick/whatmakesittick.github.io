import { describe, expect, it } from 'vitest';
import { coarseGround, fineGround, loadSummit } from './summitGround';
import type { HeightPixels, SummitBox, SummitData } from './summitGround';
import { SUMMIT_SMALL } from './summitSmall';

const BOX: SummitBox = { westM: 100, eastM: 200, northM: 200, southM: 100 };
const FAR_BOX: SummitBox = { westM: 3000, eastM: 6000, northM: 6000, southM: 3000 };
const SCALE = { box: BOX, lowestM: 1000, highestM: 1200, levels: 201 };
const STEPS = [0, 50, 100, 50, 100, 150, 100, 150, 200];

function pixelsOf(steps: readonly number[], width: number, blue = 0): HeightPixels {
  const data = Uint8ClampedArray.from(steps.flatMap((step) => [step >> 8, step & 255, blue, 255]));
  return { width, height: steps.length / width, data };
}

function base64Of(bytes: readonly number[]): string {
  return btoa(String.fromCharCode(...bytes));
}

describe('fineGround', () => {
  it('reads rows from north to south and columns from west to east', () => {
    const { groundAt, columns, rows } = fineGround(SCALE, pixelsOf(STEPS, 3), null);
    expect([columns, rows]).toEqual([3, 3]);
    expect(groundAt(-0.5, -1.5)).toBeCloseTo(-1, 6);
    expect(groundAt(1.5, -1.5)).toBeCloseTo(0, 6);
    expect(groundAt(-0.5, 0.5)).toBeCloseTo(0, 6);
    expect(groundAt(1.5, 0.5)).toBeCloseTo(1, 6);
  });

  it('runs straight between the samples and holds the edge', () => {
    const { groundAt } = fineGround(SCALE, pixelsOf(STEPS, 3), null);
    expect(groundAt(0, -1.5)).toBeCloseTo(-0.75, 6);
    expect(groundAt(-9, -9)).toBeCloseTo(-1, 6);
    expect(groundAt(9, 9)).toBeCloseTo(1, 6);
  });

  it('undoes the noise some private browsers put into read pictures', () => {
    const levels = 2048;
    const steps = Array.from({ length: 64 }, (_, index) => 500 + (index % 8) * 20);
    const noisy = pixelsOf(steps, 8, 0);
    const [spoiled, untouched] = [27 * 4, 40 * 4];
    noisy.data[spoiled] += 1;
    noisy.data[spoiled + 2] = 1;
    noisy.data[untouched] -= 1;
    const read = fineGround({ ...SCALE, levels }, noisy, null).heights;
    const clean = fineGround({ ...SCALE, levels }, pixelsOf(steps, 8), null).heights;
    read.forEach((height, index) => expect(height).toBeCloseTo(clean[index], 6));
  });

  it('leaves a real cliff alone', () => {
    const cliff = pixelsOf([0, 0, 1000, 1000], 2);
    const { heights } = fineGround({ ...SCALE, levels: 1001 }, cliff, null);
    expect(heights[2]).toBeCloseTo(1, 6);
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
  it('hands over the height function and the colours', async () => {
    const data: SummitData = { ...SCALE, heights: btoa('heights'), colours: btoa('colours') };
    const colours = {} as ImageBitmap;
    const read: string[] = [];
    const ground = await loadSummit(() => Promise.resolve(data), {
      async heights(webp) {
        read.push(await webp.text(), webp.type);
        return pixelsOf(STEPS, 3);
      },
      async colours(webp) {
        read.push(await webp.text());
        return colours;
      },
    });
    expect(read.toSorted()).toEqual(['colours', 'heights', 'image/webp']);
    expect(ground.colours).toBe(colours);
    expect(ground.groundAt(0.5, -0.5)).toBeCloseTo(0, 6);
  });
});
