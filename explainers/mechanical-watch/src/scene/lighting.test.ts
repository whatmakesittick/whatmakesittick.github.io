import { DirectionalLight } from 'three';
import { describe, expect, it } from 'vitest';
import { benchLight } from './lighting';

function shellLights() {
  return {
    key: new DirectionalLight('#ffffff', 1),
    fill: new DirectionalLight('#ffffff', 1),
    rim: new DirectionalLight('#ffffff', 1),
  };
}

describe('bench light', () => {
  it('lights the back of the movement warm from the upper left and fills it cool from behind', () => {
    const lights = shellLights();
    benchLight(lights);
    expect(lights.key.position.x).toBeLessThan(0);
    expect(lights.key.position.y).toBeGreaterThan(0);
    expect(lights.key.position.z).toBeGreaterThan(0);
    expect(lights.key.color.r).toBeGreaterThan(lights.key.color.b);
    expect(lights.fill.position.z).toBeLessThan(0);
    expect(lights.fill.color.b).toBeGreaterThan(lights.fill.color.r);
    expect(lights.rim.intensity).toBeLessThan(lights.key.intensity);
  });
});
