import { Scene } from 'three';
import { describe, expect, it } from 'vitest';
import { shellLights } from '@core/scene/lighting.testkit';
import { onlySunlight } from './lighting';

describe('space station light', () => {
  it('leaves the Sun as the only light and puts everything back', () => {
    const lights = shellLights();
    const scene = new Scene();
    scene.environmentIntensity = 0.4;
    lights.key.position.set(1, 2, 3);
    const renderer = { shadowMap: { enabled: false }, toneMappingExposure: 1.1 };
    const restore = onlySunlight(
      lights,
      scene,
      renderer as unknown as Parameters<typeof onlySunlight>[2],
    );
    expect([lights.fill.intensity, lights.rim.intensity]).toEqual([0, 0]);
    expect(scene.environmentIntensity).toBe(0);
    lights.key.intensity = 5;
    lights.key.color.set('#ff0000');
    lights.key.castShadow = true;
    lights.key.position.set(9, 9, 9);
    lights.key.target.position.set(4, 4, 4);
    renderer.shadowMap.enabled = true;
    renderer.toneMappingExposure = 2;
    restore();
    expect(lights.key).toMatchObject({ intensity: 1, castShadow: false });
    expect(lights.key.color.getHexString()).toBe('ffffff');
    expect(lights.key.position.toArray()).toEqual([1, 2, 3]);
    expect(lights.key.target.position.length()).toBe(0);
    expect([lights.fill.intensity, lights.rim.intensity]).toEqual([1, 1]);
    expect(scene.environmentIntensity).toBe(0.4);
    expect(renderer).toEqual({ shadowMap: { enabled: false }, toneMappingExposure: 1.1 });
  });
});
