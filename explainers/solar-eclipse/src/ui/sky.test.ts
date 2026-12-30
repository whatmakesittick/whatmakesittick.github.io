import { describe, expect, it } from 'vitest';
import { TWILIGHT } from '../model';
import { SKY } from '../theme';
import { skyColour } from './sky';

const rgb = (color: string) =>
  `rgb(${[1, 3, 5].map((start) => parseInt(color.slice(start, start + 2), 16)).join(' ')})`;
const brightness = (color: string) =>
  (color.match(/\d+/g) ?? []).reduce((sum, value) => sum + Number(value), 0);

describe('the sky behind the picture of the Sun', () => {
  it('goes from noon to deep twilight', () => {
    expect(skyColour(1)).toBe(rgb(SKY.noon));
    expect(skyColour(TWILIGHT)).toBe(rgb(SKY.twilight));
    expect(skyColour(0)).toBe(rgb(SKY.twilight));
  });

  it('gets darker with every step', () => {
    const steps = [1, 0.3, 0.1, 0.01, 0.001, 0.0001].map((light) => brightness(skyColour(light)));
    expect(steps).toEqual(steps.toSorted((a, b) => b - a));
    expect(new Set(steps).size).toBe(steps.length);
  });
});
