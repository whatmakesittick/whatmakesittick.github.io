import { describe, expect, it } from 'vitest';
import { runNow } from '@core/scene/pacing';
import { noiseVolume } from './noiseVolume';

const CHANNELS = [0, 1, 2, 3];
const BYTE = 255;

function pixels(): Uint8Array {
  return runNow(noiseVolume(true)).image.data as Uint8Array;
}

describe('noise volume', () => {
  it('uses the whole range in every channel', () => {
    const data = pixels();
    CHANNELS.forEach((channel) => {
      const values = data.filter((_, index) => index % CHANNELS.length === channel);
      expect(values.reduce((low, value) => Math.min(low, value))).toBe(0);
      expect(values.reduce((high, value) => Math.max(high, value))).toBe(BYTE);
    });
  });

  it('is the same on every visit', () => {
    expect(pixels()).toEqual(pixels());
  });
});
