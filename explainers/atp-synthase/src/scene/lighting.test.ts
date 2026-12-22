import { describe, expect, it } from 'vitest';
import { shellLights } from '@core/scene/lighting.testkit';
import { cellLight } from './lighting';

describe('cell light', () => {
  it('lights the motor softly from the upper front right and fills it cool', () => {
    const lights = shellLights();
    cellLight(lights);
    expect(lights.key.position.x).toBeGreaterThan(0);
    expect(lights.key.position.y).toBeGreaterThan(0);
    expect(lights.key.position.z).toBeGreaterThan(0);
    expect(lights.key.color.r).toBeGreaterThan(lights.key.color.b);
    expect(lights.fill.color.b).toBeGreaterThan(lights.fill.color.r);
    expect(lights.fill.intensity).toBeLessThan(lights.key.intensity);
  });

  it('rims the head from behind', () => {
    const lights = shellLights();
    cellLight(lights);
    expect(lights.rim.position.z).toBeLessThan(0);
    expect(lights.rim.position.y).toBeGreaterThan(0);
  });
});
