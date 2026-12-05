import { describe, expect, it } from 'vitest';
import type { InstancedMesh } from 'three';
import { Texture, Vector3 } from 'three';
import { MaterialLibrary } from '@core/scene/materials';
import { ResourceTracker } from '@core/scene/resources';
import type { SceneTextures } from '@core/scene/textures';
import type { PartContext } from '../context';
import { Blow } from './blow';
import { makeParticles } from './blowParticles';
import type { BlowSample } from './blow';
import { sampleParticle } from './blow';

const COUNT = 600;
const VISIBLE_ALPHA = 0.02;
const XYZ = 3;
const FAST_EARLY_PROGRESS = 0.08;
const LATE_PROGRESS = 0.85;
const STRETCH_RATIO = 1.5;
const ROUND_RATIO = 0.5;
const SAMPLE_SCALE = 1;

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
  const mesh = blow.root.children[0] as InstancedMesh;
  const positions = mesh.geometry.getAttribute('aCentre').array as Float32Array;
  const colors = mesh.geometry.getAttribute('aAlpha').array as Float32Array;
  const seen = Array.from({ length: COUNT }, (_, k) => k).filter((k) => colors[k] > VISIBLE_ALPHA);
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

  it('stretches early fast puffs along their motion and keeps late ones round', () => {
    const sample: BlowSample = {
      position: new Vector3(),
      stretch: new Vector3(),
      width: 0,
      alpha: 0,
    };
    const early = makeParticles(COUNT)
      .filter((particle) => particle.emit < 0.05 && particle.speed > 0.8)
      .map((particle) =>
        sampleParticle(particle, { index: 3, progress: FAST_EARLY_PROGRESS }, SAMPLE_SCALE, sample),
      )
      .map((result) => result.stretch.length() / result.width);
    const late = makeParticles(COUNT)
      .filter((particle) => particle.emit < 0.5)
      .map((particle) =>
        sampleParticle(particle, { index: 3, progress: LATE_PROGRESS }, SAMPLE_SCALE, sample),
      )
      .map((result) => result.stretch.length() / result.width);
    expect(Math.min(...early)).toBeGreaterThan(STRETCH_RATIO);
    expect(Math.max(...late)).toBeLessThan(ROUND_RATIO);
  });
});
