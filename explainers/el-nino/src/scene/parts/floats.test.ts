import { describe, expect, it } from 'vitest';
import { floatScale } from './floats';

const NEAR = 20;
const FAR = 45;
const DESKTOP_PIXEL = 0.0007;
const PHONE_PIXEL = 0.0015;

function pixelsAcross(pixel: number, distance: number): number {
  return (2 * floatScale(pixel, distance)) / (pixel * distance);
}

describe('the floats', () => {
  it('keep their own size near the camera and before the first frame', () => {
    expect(floatScale(DESKTOP_PIXEL, NEAR)).toBe(floatScale(0, NEAR));
  });

  it('grow on a small screen until they can be told apart', () => {
    expect(floatScale(PHONE_PIXEL, FAR)).toBeGreaterThan(floatScale(DESKTOP_PIXEL, NEAR));
    expect(pixelsAcross(PHONE_PIXEL, NEAR)).toBeGreaterThan(11);
  });
});
