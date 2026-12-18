import { DirectionalLight, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { SUN, sunDirection } from '../theme';
import { airTaxiLight } from './lighting';

describe('air taxi lighting', () => {
  it('puts the key light in the sun and restores the rig', () => {
    const lighting = {
      key: new DirectionalLight('#ffffff', 1),
      fill: new DirectionalLight('#ffffff', 1),
      rim: new DirectionalLight('#ffffff', 1),
    };
    const restore = airTaxiLight(lighting);
    const sun = new Vector3(...sunDirection(SUN));
    expect(lighting.key.position.clone().normalize().dot(sun)).toBeCloseTo(1, 5);
    expect(lighting.fill.position.y).toBeGreaterThan(0);
    restore();
    expect(lighting.key.intensity).toBe(1);
    expect(lighting.rim.position.length()).toBeCloseTo(1, 5);
  });
});
