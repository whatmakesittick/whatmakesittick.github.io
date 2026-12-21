import { DirectionalLight } from 'three';
import { describe, expect, it } from 'vitest';
import { HALL_LOOKS, humanoidRobotLight } from './lighting';

describe('humanoid robot lighting', () => {
  it('sets a key from above, a rim from behind and restores the rig', () => {
    const lighting = {
      key: new DirectionalLight('#ffffff', 1),
      fill: new DirectionalLight('#ffffff', 1),
      rim: new DirectionalLight('#ffffff', 1),
    };
    const restore = humanoidRobotLight(lighting);
    expect(lighting.key.intensity).toBe(HALL_LOOKS.dark.key.intensity);
    expect(lighting.key.position.y).toBeGreaterThan(lighting.key.position.z);
    expect(lighting.rim.position.z).toBeLessThan(0);
    restore();
    expect(lighting.key.intensity).toBe(1);
    expect(lighting.fill.position.length()).toBeCloseTo(1, 5);
  });
});
