import { describe, expect, it } from 'vitest';
import { DirectionalLight, HemisphereLight, Scene } from 'three';
import { flyingHoverboardLight } from './lighting';

function rig() {
  const scene = new Scene();
  const lights = {
    key: new DirectionalLight('#ffffff', 2),
    fill: new DirectionalLight('#ffffff', 0.5),
    rim: new DirectionalLight('#ffffff', 1),
  };
  scene.add(lights.key, lights.fill, lights.rim);
  return { scene, lights };
}

describe('flying hoverboard light', () => {
  it('adds a sky light and restores the rig', () => {
    const { scene, lights } = rig();
    const before = lights.key.position.clone();
    const restore = flyingHoverboardLight(lights);
    expect(scene.children.some((child) => child instanceof HemisphereLight)).toBe(true);
    expect(lights.key.position.y).toBeGreaterThan(0);
    restore();
    expect(scene.children.some((child) => child instanceof HemisphereLight)).toBe(false);
    expect(lights.key.position.equals(before)).toBe(true);
    expect(lights.key.intensity).toBe(2);
  });
});
