import { afterEach, describe, expect, it, vi } from 'vitest';
import { moonData } from './moon.data';
import { readMoon, webpOf } from './moonData';

const MOST_BYTES = 50_000;
const FORMAT_LETTERS = 12;

async function headerOf(blob: Blob): Promise<string> {
  const bytes = new Uint8Array(await blob.arrayBuffer()).slice(0, FORMAT_LETTERS);
  return String.fromCharCode(...bytes);
}

describe('moon data', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('holds two WebP images that stay small together', async () => {
    const images = [webpOf(moonData.color), webpOf(moonData.relief)];
    for (const image of images) {
      expect(await headerOf(image)).toMatch(/^RIFF[\s\S]{4}WEBP$/);
      expect(image.type).toBe('image/webp');
    }
    expect(images[0].size + images[1].size).toBeLessThan(MOST_BYTES);
  });

  it('covers the deepest basin and the highest rim', () => {
    expect(moonData.lowestKm).toBeLessThan(-8.8);
    expect(moonData.highestKm).toBeGreaterThan(10.5);
  });

  it('reads the relief as plain numbers, without a colour profile', async () => {
    const decode = vi.fn((blob: Blob, options?: ImageBitmapOptions) =>
      Promise.resolve({ blob, options } as unknown as ImageBitmap),
    );
    vi.stubGlobal('createImageBitmap', decode);
    await readMoon(moonData);
    expect(decode).toHaveBeenCalledTimes(2);
    expect(decode.mock.calls.map(([, options]) => options?.colorSpaceConversion)).toEqual([
      undefined,
      'none',
    ]);
  });
});
