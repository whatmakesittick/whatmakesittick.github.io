import {
  AddEquation,
  BufferAttribute,
  BufferGeometry,
  Color,
  CustomBlending,
  DoubleSide,
  Mesh,
  OneFactor,
  ShaderMaterial,
  Vector3,
} from 'three';
import type { IUniform } from 'three';
import { FULL_TURN, toRadians } from '@core/math';
import type { ResourceTracker } from '@core/scene/resources';
import type { AssemblyState } from '../../ids';
import { dipoleOf, placeAt, ringPlace } from '../../model';
import { nightShare, waveAt } from './ring';
import { BAND_FRAGMENT, BAND_VERTEX } from './shaders/band';
import { placeKm } from './strands';

const HOURS = 181;
const PROFILE = [
  [-0.12, 0],
  [0.06, 0.55],
  [0.24, 1],
  [0.45, 0.8],
  [0.66, 0.62],
  [0.9, 0.3],
  [1.15, 0],
] as const;
const BAND_KM = 116;
const UNEVEN = 0.3;

export interface Band {
  readonly mesh: Mesh;
  readonly tone: Color;
  lay(ring: AssemblyState['ring']): void;
}

export function buildBand(
  tracker: ResourceTracker,
  shared: Record<'uClip' | 'uEye' | 'uGlobe', IUniform>,
): Band {
  const across = PROFILE.length;
  const places = new BufferAttribute(new Float32Array(HOURS * across * 3), 3);
  const lights = new BufferAttribute(new Float32Array(HOURS * across), 1);
  const faces: number[] = [];
  for (let step = 0; step < HOURS - 1; step += 1) {
    for (let row = 0; row < across - 1; row += 1) {
      const here = step * across + row;
      faces.push(here, here + 1, here + across, here + 1, here + across + 1, here + across);
    }
  }
  const geometry = tracker.track(new BufferGeometry());
  geometry.setAttribute('position', places);
  geometry.setAttribute('aLight', lights);
  geometry.setIndex(faces);
  const tone = new Color(0, 0, 0);
  const material = new ShaderMaterial({
    vertexShader: BAND_VERTEX,
    fragmentShader: BAND_FRAGMENT,
    uniforms: { ...shared, uTone: { value: tone } },
    depthTest: false,
    depthWrite: false,
    side: DoubleSide,
    blending: CustomBlending,
    blendEquation: AddEquation,
    blendSrc: OneFactor,
    blendDst: OneFactor,
  });
  const mesh = new Mesh(geometry, tracker.track(material));
  mesh.frustumCulled = false;
  const place = new Vector3();
  return {
    mesh,
    tone,
    lay(ring) {
      for (let step = 0; step < HOURS; step += 1) {
        const hour = (step / (HOURS - 1) - 0.5) * FULL_TURN;
        const uneven = 1 + UNEVEN * waveAt(hour, 2);
        PROFILE.forEach(([share, light], row) => {
          const { latitude, turnDeg } = dipoleOf(placeAt(ringPlace(ring, share, hour)));
          const index = step * across + row;
          placeKm(toRadians(latitude), toRadians(turnDeg), 0, BAND_KM, place);
          places.setXYZ(index, place.x, place.y, place.z);
          lights.setX(index, light * uneven * nightShare(hour));
        });
      }
      places.needsUpdate = true;
      lights.needsUpdate = true;
    },
  };
}
