import { describe, expect, it, vi } from 'vitest';
import { PICTURE_IDS, loadPictures } from './pictures';
import type { PictureData } from './pictures';
import { PICTURES } from './pictures.data';

const WEBP = [0x52, 0x49, 0x46, 0x46];
const MOST_BYTES = 780_000;

describe('the pictures', () => {
  it('holds one webp for each picture, within its share of the page', () => {
    expect(Object.keys(PICTURES).sort()).toEqual([...PICTURE_IDS].sort());
    const files = Object.values(PICTURES).map((text) => Buffer.from(text, 'base64'));
    files.forEach((file) => expect([...file.subarray(0, WEBP.length)]).toEqual(WEBP));
    expect(files.reduce((sum, { length }) => sum + length, 0)).toBeLessThan(MOST_BYTES);
  });

  it('reads every picture under its own name', async () => {
    const data = Object.fromEntries(PICTURE_IDS.map((id) => [id, btoa(id)])) as PictureData;
    const read = vi.fn(async (webp: Blob) => (await webp.text()) as unknown as ImageBitmap);
    expect(await loadPictures(async () => data, read)).toEqual(
      Object.fromEntries(PICTURE_IDS.map((id) => [id, id])),
    );
  });
});
