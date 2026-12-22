import { DirectionalLight } from 'three';
import { describe, expect, it } from 'vitest';
import { aimLights, applyLight, applyLights } from './lighting';

function shellLights() {
  return {
    key: new DirectionalLight('#ffffff', 1),
    fill: new DirectionalLight('#ffffff', 1),
    rim: new DirectionalLight('#ffffff', 1),
  };
}

function snapshot(light: DirectionalLight) {
  return [light.color.getHexString(), light.intensity, light.position.toArray()];
}

const TONE = { color: '#ff8800', intensity: 2.5 };

describe('scene lights', () => {
  it('sets one light and puts it back as it was', () => {
    const light = new DirectionalLight('#ffffff', 1);
    light.position.set(1, 2, 3);
    const restore = applyLight(light, { ...TONE, position: [7, 8, 9] });
    expect(snapshot(light)).toEqual(['ff8800', 2.5, [7, 8, 9]]);
    restore();
    expect(snapshot(light)).toEqual(['ffffff', 1, [1, 2, 3]]);
  });

  it('sets all three lights and restores them together', () => {
    const lights = shellLights();
    const before = Object.values(lights).map(snapshot);
    const restore = applyLights(lights, {
      key: { ...TONE, position: [1, 0, 0] },
      fill: { ...TONE, intensity: 0.5, position: [0, 2, 0] },
      rim: { ...TONE, intensity: 1.5, position: [0, 0, 3] },
    });
    expect(lights.key.position.toArray()).toEqual([1, 0, 0]);
    expect(lights.fill.intensity).toBe(0.5);
    expect(lights.rim.position.toArray()).toEqual([0, 0, 3]);
    restore();
    expect(Object.values(lights).map(snapshot)).toEqual(before);
  });

  it('places aimed lights along their directions at one distance', () => {
    const lights = shellLights();
    const before = Object.values(lights).map(snapshot);
    const restore = aimLights(
      lights,
      {
        key: { ...TONE, direction: [0, 4, 0] },
        fill: { ...TONE, direction: [-3, 0, 4] },
        rim: { ...TONE, direction: [0, 0, -0.1] },
      },
      10,
    );
    expect(lights.key.position.toArray()).toEqual([0, 10, 0]);
    expect(lights.fill.position.x).toBeCloseTo(-6);
    expect(lights.fill.position.z).toBeCloseTo(8);
    expect(lights.rim.position.length()).toBeCloseTo(10);
    restore();
    expect(Object.values(lights).map(snapshot)).toEqual(before);
  });
});
