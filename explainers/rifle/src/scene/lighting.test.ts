import { DirectionalLight } from 'three';
import { describe, expect, it } from 'vitest';
import { rifleLight } from './lighting';

function shellLights() {
  return {
    key: new DirectionalLight('#ffffff', 1),
    fill: new DirectionalLight('#ffffff', 1),
    rim: new DirectionalLight('#ffffff', 1),
  };
}

describe('rifle light', () => {
  it('keys warm from the front right above and fills cool and softer from the stock side', () => {
    const lights = shellLights();
    rifleLight(lights);
    expect(lights.key.position.x).toBeGreaterThan(0);
    expect(lights.key.position.y).toBeGreaterThan(0);
    expect(lights.key.position.z).toBeGreaterThan(0);
    expect(lights.key.color.r).toBeGreaterThan(lights.key.color.b);
    expect(lights.fill.position.x).toBeLessThan(0);
    expect(lights.fill.color.b).toBeGreaterThan(lights.fill.color.r);
    expect(lights.fill.intensity).toBeLessThan(lights.key.intensity);
  });

  it('rims the top of the rifle from behind', () => {
    const lights = shellLights();
    rifleLight(lights);
    expect(lights.rim.position.z).toBeLessThan(0);
    expect(lights.rim.position.y).toBeGreaterThan(0);
  });
});
