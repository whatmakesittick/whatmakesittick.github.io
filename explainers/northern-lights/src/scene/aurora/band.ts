import { BufferAttribute, BufferGeometry, Color, Mesh, ShaderMaterial } from 'three';
import type { IUniform } from 'three';
import { FULL_TURN, toDegrees } from '@core/math';
import type { ResourceTracker } from '@core/scene/resources';
import type { AssemblyState } from '../../ids';
import { EARTH_KM, KP_RANGE } from '../../model';
import { dipoleOn, radiiAt } from '../stage';
import { ADDED } from './pass';
import { nightShare, northOf } from './ring';
import { BAND_FRAGMENT, BAND_VERTEX } from './shaders/band';
import { ORIGIN_KM } from './strands';

const HOURS = 145;
const SHARES = [-0.45, -0.2, 0, 0.25, 0.5, 0.75, 1, 1.25, 1.5] as const;
const LAYERS = [290, 114].map(radiiAt);
const SEEN_FROM_KM = { FROM_KM: 900, FULL_KM: 4000 } as const;
const RED = { least: 0.004, most: 0.09, power: 2.2 } as const;

export interface Band {
  readonly mesh: Mesh;
  readonly tone: Color;
  lay(ring: AssemblyState['ring']): void;
}

export function buildBand(
  tracker: ResourceTracker,
  shared: Record<'uClip' | 'uEye' | 'uGlobe' | 'uTints' | 'uLift' | 'uShimmer', IUniform>,
): Band {
  const across = SHARES.length;
  const sheet = HOURS * across;
  const count = sheet * LAYERS.length;
  const places = new BufferAttribute(new Float32Array(count * 3), 3);
  const spots = new BufferAttribute(new Float32Array(count * 4), 4);
  const faces: number[] = [];
  LAYERS.forEach((_radii, layer) => {
    for (let step = 0; step < HOURS - 1; step += 1) {
      for (let row = 0; row < across - 1; row += 1) {
        const here = layer * sheet + step * across + row;
        faces.push(here, here + 1, here + across, here + 1, here + across + 1, here + across);
      }
    }
  });
  const geometry = tracker.track(new BufferGeometry());
  geometry.setAttribute('position', places);
  geometry.setAttribute('aAt', spots);
  geometry.setIndex(faces);
  const tone = new Color(0, 0, 0);
  const uRed = { value: 0 };
  const decimals = Object.entries({ ...SEEN_FROM_KM, EARTH: EARTH_KM });
  const material = new ShaderMaterial({
    vertexShader: BAND_VERTEX,
    fragmentShader: BAND_FRAGMENT,
    defines: Object.fromEntries(decimals.map(([name, value]) => [name, value.toFixed(1)])),
    uniforms: { ...shared, uTone: { value: tone }, uRed },
    ...ADDED,
  });
  const mesh = new Mesh(geometry, tracker.track(material));
  mesh.frustumCulled = false;
  return {
    mesh,
    tone,
    lay(ring) {
      const north = northOf(ring);
      const { least, most, power } = RED;
      const storm = (ring.kp / KP_RANGE.max) ** power;
      uRed.value = ring.night ? 0 : least + (most - least) * storm;
      for (let step = 0; step < HOURS; step += 1) {
        const hour = (step / (HOURS - 1) - 0.5) * FULL_TURN;
        const turnDeg = ring.midnightTurnDeg + toDegrees(hour);
        const night = nightShare(hour);
        SHARES.forEach((share, row) => {
          const latitude = toDegrees(north(hour, share));
          LAYERS.forEach((radii, layer) => {
            const place = dipoleOn({ latitude, turnDeg }, radii);
            place.multiplyScalar(EARTH_KM).sub(ORIGIN_KM);
            const index = layer * sheet + step * across + row;
            places.setXYZ(index, place.x, place.y, place.z);
            spots.setXYZW(index, hour, share, 1 - layer, night);
          });
        });
      }
      places.needsUpdate = true;
      spots.needsUpdate = true;
    },
  };
}
