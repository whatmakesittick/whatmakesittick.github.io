import { Matrix3, Matrix4, Quaternion } from 'three';
import type { Texture, Mesh } from 'three';
import { readCoast } from '@core/earth/earthData';
import type { EarthData } from '@core/earth/earthData';
import { STRUCTURE_GROUP } from '@core/scene/materials';
import { meshOf } from '@core/scene/meshes';
import type { Steps } from '@core/scene/pacing';
import { EARTH_RADIUS } from '../../model/scale';
import { globeGrid } from '../geometry/globeGrid';
import { MASK_PLANS, biomeMap, landMask } from '../geometry/landMasks';
import { noiseVolume } from '../geometry/noiseVolume';
import { shaded } from './context';
import type { PartContext } from './context';
import { GLOBE_FRAGMENT, GLOBE_VERTEX } from './globeShader';

const GRID = { rings: 110, sectors: 160, crowding: 1.35 } as const;

export interface Globe {
  readonly mesh: Mesh;
  readonly landMap: Texture;
  readonly noise: Texture;
  turn(rotation: Quaternion): void;
}

export function* buildGlobe(context: PartContext, earth: EarthData): Steps<Globe> {
  const { tracker, software } = context;
  const rings = readCoast(earth.coast);
  yield;
  const world = tracker.track(yield* landMask(rings, MASK_PLANS.world, software));
  yield;
  const detail = tracker.track(yield* landMask(rings, MASK_PLANS.detail, software));
  yield;
  const biomes = tracker.track(biomeMap());
  yield;
  const noise = tracker.track(yield* noiseVolume(software));
  const toGround = new Matrix3();
  const material = shaded(
    context,
    STRUCTURE_GROUP,
    {
      uWorld: { value: world },
      uDetail: { value: detail },
      uBiomes: { value: biomes },
      uNoise: { value: noise },
      uToGround: { value: toGround },
    },
    {
      vertexShader: GLOBE_VERTEX,
      fragmentShader: GLOBE_FRAGMENT,
      defines: software ? {} : { CLOUDS: '' },
    },
  );
  const mesh = meshOf(context, globeGrid(EARTH_RADIUS, GRID), material);
  mesh.name = 'globe';
  mesh.onBeforeRender = context.screen.measure;
  const inverse = new Quaternion();
  const matrix = new Matrix4();
  return {
    mesh,
    landMap: world,
    noise,
    turn(rotation) {
      toGround.setFromMatrix4(matrix.makeRotationFromQuaternion(inverse.copy(rotation).invert()));
    },
  };
}
