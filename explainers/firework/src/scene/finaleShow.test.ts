import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { strongest } from './finaleShow';
import { MOST_LIGHTS } from './parts/night';
import type { SkyLight } from './parts/night';

function lights(strengths: readonly number[]): SkyLight[] {
  return strengths.map((strength, index) => ({
    glow: new Vector3(strength, 0, 0),
    place: new Vector3(index, 0, 0),
    radius: 10,
  }));
}

function strengthsOf(chosen: readonly SkyLight[]): number[] {
  return chosen.map(({ glow }) => glow.length());
}

describe('the lights the finale may show at once', () => {
  it('keeps the brightest ones in order', () => {
    const chosen = strongest(lights([0.1, 0.5, 0.2, 0.05, 0.3, 0.02, 0.4, 0.15]));
    expect(chosen).toHaveLength(MOST_LIGHTS);
    expect(chosen.map(({ place }) => place.x)).toEqual([1, 6, 4, 2, 7, 0]);
    expect(strengthsOf(chosen)[0]).toBeCloseTo(0.5, 6);
  });

  it('dims them together when the sky would be too bright', () => {
    const [first, second, third] = strengthsOf(strongest(lights([3, 1, 2])));
    expect(first / third).toBeCloseTo(3, 6);
    expect(first / second).toBeCloseTo(1.5, 6);
    expect(first + second + third).toBeLessThan(3);
  });

  it('leaves a dark sky dark', () => {
    expect(strongest([])).toEqual([]);
    expect(strengthsOf(strongest(lights([0, 0])))).toEqual([0, 0]);
  });
});
