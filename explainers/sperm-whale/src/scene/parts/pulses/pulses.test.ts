import { describe, expect, it } from 'vitest';
import { PULSE_LIFE_S, PULSE_SPEED_MS, pulseAges } from '../../../model/sound';
import { clickFade, echoFade, flashFrom } from './pulses';

describe('click rings', () => {
  it('fade out by the end of their life, faster and fainter in a buzz', () => {
    expect(clickFade(0.3, false)).toBeGreaterThan(0.5);
    expect(clickFade(PULSE_LIFE_S, false)).toBe(0);
    expect(clickFade(0.3, true)).toBeLessThan(clickFade(0.3, false) / 2);
    expect(clickFade(1.2, true)).toBe(0);
  });

  it('send back a fainter echo that is gone once it reaches her', () => {
    const distanceM = 20;
    expect(echoFade(0.2, distanceM, false)).toBeLessThan(clickFade(0.2, false));
    expect(echoFade(distanceM / PULSE_SPEED_MS, distanceM, false)).toBe(0);
  });

  it('flash the squid when a ring arrives and let the flash die away', () => {
    expect(flashFrom([], false)).toBe(0);
    expect(flashFrom([0.05], false)).toBeGreaterThan(0.8);
    expect(flashFrom([1.5], false)).toBeLessThan(0.05);
  });
});

describe('click train in the hunt', () => {
  it('keeps three or four rings alive, growing wider and fainter from the head', () => {
    [0.1, 0.35, 0.6, 0.85].forEach((clock) => {
      const ages = pulseAges('clicks', clock);
      expect(ages.length).toBeGreaterThanOrEqual(3);
      expect(ages.length).toBeLessThanOrEqual(4);
      const radii = ages.map((age) => age * PULSE_SPEED_MS);
      const fades = ages.map((age) => clickFade(age, false));
      expect(radii).toEqual([...radii].sort((a, b) => a - b));
      expect(fades).toEqual([...fades].sort((a, b) => b - a));
      expect(Math.max(...radii)).toBeLessThanOrEqual(12);
    });
  });
});
