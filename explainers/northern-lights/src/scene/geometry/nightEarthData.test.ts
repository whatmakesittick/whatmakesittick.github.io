import { afterEach, describe, expect, it, vi } from 'vitest';
import { readNightEarth } from './nightEarthData';
import type { NightEarthPictures } from './nightEarthData';

const PICTURES: NightEarthPictures = {
  land: btoa('land'),
  lights: btoa('lights'),
  nearLights: btoa('near'),
  nearBox: [-130, 35, -60, 72],
};

afterEach(() => vi.unstubAllGlobals());

describe('the pictures of the Earth at night', () => {
  it('are read as three pictures with the box of the sharp one', async () => {
    const decode = vi.fn(async (blob: Blob) => ({ name: await blob.text(), type: blob.type }));
    vi.stubGlobal('createImageBitmap', decode);
    const { land, lights, nearLights, nearBox } = await readNightEarth(PICTURES);
    expect([land, lights, nearLights]).toEqual(
      ['land', 'lights', 'near'].map((name) => ({ name, type: 'image/webp' })),
    );
    expect(nearBox).toEqual(PICTURES.nearBox);
  });
});
