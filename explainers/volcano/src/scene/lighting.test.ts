import { DirectionalLight, Scene } from 'three';
import { describe, expect, it } from 'vitest';
import { volcanoLight } from './lighting';

describe('the light', () => {
  it('leaves the block to its own Sun and fire, and gives the studio lights back', () => {
    const scene = new Scene();
    scene.environmentIntensity = 0.5;
    const lights = {
      key: new DirectionalLight(),
      fill: new DirectionalLight(),
      rim: new DirectionalLight(),
    };
    const renderer = { shadowMap: { enabled: true } } as Parameters<typeof volcanoLight>[2];
    const lit = () => Object.values(lights).filter(({ visible }) => visible).length;
    const restore = volcanoLight(lights, scene, renderer);
    expect([lit(), scene.environmentIntensity, renderer.shadowMap.enabled]).toEqual([0, 0, false]);
    restore();
    expect([lit(), scene.environmentIntensity, renderer.shadowMap.enabled]).toEqual([3, 0.5, true]);
  });
});
