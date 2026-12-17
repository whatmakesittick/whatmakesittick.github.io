import { DirectionalLight } from 'three';
import { describe, expect, it } from 'vitest';
import { UNDERGROUND_LOOKS, tunnelBoringMachineLight } from './lighting';

describe('tunnel boring machine lighting', () => {
  it('sets a weak key from above and restores the rig', () => {
    const lighting = {
      key: new DirectionalLight('#ffffff', 1),
      fill: new DirectionalLight('#ffffff', 1),
      rim: new DirectionalLight('#ffffff', 1),
    };
    const restore = tunnelBoringMachineLight(lighting);
    expect(lighting.key.intensity).toBe(UNDERGROUND_LOOKS.dark.key.intensity);
    expect(lighting.key.position.y).toBeGreaterThan(0);
    expect(lighting.rim.position.z).toBeLessThan(0);
    restore();
    expect(lighting.key.intensity).toBe(1);
    expect(lighting.fill.position.length()).toBeCloseTo(1, 5);
  });
});
