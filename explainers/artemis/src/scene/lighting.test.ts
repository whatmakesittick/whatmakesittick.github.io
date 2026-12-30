import { DirectionalLight, Scene } from 'three';
import { describe, expect, it } from 'vitest';
import { artemisLight } from './lighting';

describe('the light', () => {
  it('leaves the stage to the Sun of the scene, and gives the studio lights back', () => {
    const scene = new Scene();
    scene.environmentIntensity = 0.5;
    const lights = {
      key: new DirectionalLight(),
      fill: new DirectionalLight(),
      rim: new DirectionalLight(),
    };
    const renderer = { shadowMap: { enabled: false } } as Parameters<typeof artemisLight>[2];
    const lit = () => Object.values(lights).filter(({ visible }) => visible).length;
    const restore = artemisLight(lights, scene, renderer);
    expect(lit()).toBe(0);
    expect(scene.environmentIntensity).toBeLessThan(0.5);
    expect(renderer.shadowMap.enabled).toBe(true);
    restore();
    expect(lit()).toBe(3);
    expect(scene.environmentIntensity).toBe(0.5);
    expect(renderer.shadowMap.enabled).toBe(false);
  });
});
