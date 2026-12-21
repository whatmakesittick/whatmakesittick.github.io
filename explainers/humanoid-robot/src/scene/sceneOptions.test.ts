import { BoxGeometry, Mesh, MeshStandardMaterial } from 'three';
import type { Intersection } from 'three';
import { describe, expect, it } from 'vitest';
import { SCENE_OPTIONS, blocksLabels } from './sceneOptions';

describe('humanoid robot scene options', () => {
  it('lets the camera come close to a fingertip and back to the whole hall', () => {
    expect(SCENE_OPTIONS.camera?.near).toBe(0.01);
    expect(SCENE_OPTIONS.camera?.distance).toEqual({ min: 0.12, max: 14 });
    expect(SCENE_OPTIONS.camera?.floorMargin).toBe(0.02);
  });

  it('keeps the hall and the overlays lit while a part is highlighted', () => {
    expect(SCENE_OPTIONS.highlight?.undimmed).toEqual(
      expect.arrayContaining([
        'backdrop',
        'groundForce',
        'pressurePoint',
        'centreOfMass',
        'lightStrip',
      ]),
    );
  });

  it('fades the hall into the background beyond the furthest zoom', () => {
    const fog = SCENE_OPTIONS.fog;
    expect(fog?.color).toBe(SCENE_OPTIONS.background);
    expect(fog?.near).toBeGreaterThan(SCENE_OPTIONS.camera?.distance?.min ?? 0);
  });

  it('lets label rays through a fading shell but not through a solid one', () => {
    const material = new MeshStandardMaterial({ transparent: true });
    const hit = { object: new Mesh(new BoxGeometry(), material) } as unknown as Intersection;
    expect(blocksLabels(hit)).toBe(true);
    material.depthWrite = false;
    expect(blocksLabels(hit)).toBe(false);
  });
});
