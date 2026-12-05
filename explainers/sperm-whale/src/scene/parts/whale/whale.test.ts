import { Texture } from 'three';
import type { BufferAttribute, Mesh, ShaderMaterial } from 'three';
import { describe, expect, it } from 'vitest';
import { MaterialLibrary } from '@core/scene/materials';
import { ResourceTracker } from '@core/scene/resources';
import type { SceneTextures } from '@core/scene/textures';
import { NEUTRAL_BODY_POSE } from '../contracts';
import type { PartContext } from '../context';
import { WaterLight } from '../sea/waterLight';
import { ADULT_SKIN, CALF_SKIN } from './skin/skinMaterial';
import { decodeWhaleMesh } from './meshData';
import { CALF, MOTHER } from './variants';
import { buildWhale } from './whale';
import type { Whale } from './whale';
import { runNow } from '@core/scene/pacing';
import { whaleMeshData } from './whaleMesh.data';

const MESH = decodeWhaleMesh(whaleMeshData);
const EYE_SPOT_TOLERANCE_M = 0.25;

function context(): PartContext {
  return {
    materials: new MaterialLibrary(),
    textures: { dot: new Texture(), glow: new Texture(), dispose: () => {} } as SceneTextures,
    tracker: new ResourceTracker(),
  };
}

function eyeSpotOf(whale: Whale): { x: number; y: number } {
  const skin = whale.root.getObjectByName(`${whale.root.name}-skin`) as Mesh;
  return (skin.material as ShaderMaterial).uniforms.uEyeSpot.value;
}

describe('whale', () => {
  it('puts the eye patch where each variant has its eyes', () => {
    for (const [variant, look] of [
      [MOTHER, ADULT_SKIN],
      [CALF, CALF_SKIN],
    ] as const) {
      const spot = eyeSpotOf(runNow(buildWhale(context(), new WaterLight(), MESH, variant)));
      expect(Math.abs(spot.x - look.eyeSpotM[0])).toBeLessThan(EYE_SPOT_TOLERANCE_M);
      expect(Math.abs(spot.y - look.eyeSpotM[1])).toBeLessThan(EYE_SPOT_TOLERANCE_M);
    }
  });

  it('skins a hidden attached part only once it is shown, and lets it go', () => {
    const whale = runNow(buildWhale(context(), new WaterLight(), MESH, MOTHER));
    const skin = whale.root.getObjectByName('mother-skin') as Mesh;
    const [copy] = whale.attach(
      { copy: MESH.parts.skin },
      () => skin.material as ShaderMaterial,
      () => 'surface',
    );
    const positions = copy.geometry.getAttribute('position') as BufferAttribute;
    const rest = positions.version;
    whale.setBodyPose({ ...NEUTRAL_BODY_POSE, strokeAmplitude: 1, strokePhase: 0.3 });
    expect(copy.visible).toBe(false);
    expect(positions.version).toBe(rest);
    copy.visible = true;
    whale.skinShown();
    expect(positions.version).toBeGreaterThan(rest);
    const shown = skin.geometry.getAttribute('position').array;
    positions.array.forEach((value, i) => expect(Math.abs(value - shown[i])).toBeLessThan(1e-4));
    whale.detach([copy]);
    expect(copy.parent).toBeNull();
  });
});
