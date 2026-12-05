import { describe, expect, it } from 'vitest';
import type { Points } from 'three';
import { Texture } from 'three';
import { MaterialLibrary } from '@core/scene/materials';
import { ResourceTracker } from '@core/scene/resources';
import type { SceneTextures } from '@core/scene/textures';
import type { PartContext } from '../context';
import { Blow } from './blow';

const COUNT = 600;
const VISIBLE_ALPHA = 0.02;
const XYZ = 3;
const RGBA = 4;

function context(): PartContext {
  const texture = new Texture();
  return {
    materials: new MaterialLibrary(),
    textures: { dot: texture, glow: texture, shadow: texture, dispose: () => {} } as SceneTextures,
    tracker: new ResourceTracker(),
  };
}

function plume(progress: number, index = 3) {
  const blow = new Blow(context(), 'blow', COUNT, 1);
  blow.show({ index, progress }, -0.4);
  const points = blow.root.children[0] as Points;
  const positions = points.geometry.getAttribute('position').array as Float32Array;
  const colors = points.geometry.getAttribute('color').array as Float32Array;
  const seen = Array.from({ length: COUNT }, (_, k) => k).filter(
    (k) => colors[k * RGBA + 3] > VISIBLE_ALPHA,
  );
  const axis = (k: number, offset: number) => positions[k * XYZ + offset];
  const mean = (offset: number) => seen.reduce((sum, k) => sum + axis(k, offset), 0) / seen.length;
  const top = Math.max(...seen.map((k) => axis(k, 1)));
  return { positions: Array.from(positions), mean, top, seen: seen.length };
}

describe('the blow', () => {
  it('is the same plume every time for the same moment', () => {
    expect(plume(0.4).positions).toEqual(plume(0.4).positions);
  });

  it('is a low bushy puff that leans forward and to her left', () => {
    const { mean, top, seen } = plume(0.4);
    expect(seen).toBeGreaterThan(COUNT / 3);
    expect(top).toBeGreaterThan(2);
    expect(top).toBeLessThan(5.5);
    expect(mean(0)).toBeGreaterThan(0.3);
    expect(mean(2)).toBeLessThan(-0.2);
  });

  it('thins out by the end of the breath', () => {
    expect(plume(0.99).seen).toBeLessThan(plume(0.4).seen / 4);
  });
});
