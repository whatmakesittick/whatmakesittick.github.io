import { CanvasTexture, InstancedBufferAttribute, PlaneGeometry, ShaderMaterial } from 'three';
import type { InstancedMesh } from 'three';
import { UNDIMMED_GROUP } from '@core/scene/materials';
import { registered } from '@core/scene/meshes';
import type { AssemblyState } from '../../../ids';
import { instancedOf } from '../context';
import { SUN_DIRECTION } from '../lights';
import type { PartContext } from '../context';
import type { Clod } from './clods';
import { cloudDust } from './dustCloud';
import { dustColours, paintDustAtlas } from './dustLook';
import { DUST_ATTRIBUTES, DUST_KIND, DustList, RECORD_FLOATS } from './dustRecord';
import { DUST_FRAGMENT, DUST_VERTEX } from './dustShader';
import { TRICKLE_RAMP_S, trickleDust } from './dustTrickle';
import { hash, smooth } from './geometry';
import { FLOOR, HALF, LENGTH, TOP } from './pieces';
import type { Cell } from './plug';

const WIND = [0.3, 0.02, 0.12];
const STREAK_EXPOSURE_S = 0.2;
const CLEAR_Y: readonly (readonly [number, number])[] = [
  [132, 16],
  [134, 9],
  [137, 1.5],
  [139, -3],
  [141, -6],
  [146, -7],
  [152, -9.5],
];
interface Thinning {
  share: Readonly<Record<number, number>>;
  puff: { size: number; opacity: number; maxOpacity: number };
}

const SOFTWARE_THINNING: Thinning = {
  share: { [DUST_KIND.grain]: 0.3, [DUST_KIND.streak]: 0.4, [DUST_KIND.puff]: 0.15 },
  puff: { size: 0.75, opacity: 1.9, maxOpacity: 0.62 },
};
const GPU_THINNING: Thinning = {
  share: { [DUST_KIND.grain]: 1, [DUST_KIND.streak]: 1, [DUST_KIND.puff]: 0.5 },
  puff: { size: 0.92, opacity: 1.45, maxOpacity: 0.62 },
};
const FIELD = { z: 2, velocityZ: 6, drag: 8, life: 7, size: 12, size2: 13, opacity: 14, look: 15 };
const VARIANTS = 8;

type Record20 = number[];

function sample(points: readonly (readonly [number, number])[], s: number): number {
  const after = points.findIndex(([at]) => at >= s);
  if (after <= 0) return after === 0 ? points[0][1] : points[points.length - 1][1];
  const [s0, v0] = points[after - 1];
  const [s1, v1] = points[after];
  return v0 + ((v1 - v0) * (s - s0)) / (s1 - s0);
}

function records(list: DustList): Record20[] {
  return Array.from({ length: list.count }, (_, i) =>
    list.values.slice(i * RECORD_FLOATS, (i + 1) * RECORD_FLOATS),
  );
}

function kindOf(record: Record20): number {
  return Math.floor(record[FIELD.look] / VARIANTS);
}

function depthKey(record: Record20): number {
  const drag = record[FIELD.drag];
  const travel = drag > 0.01 ? Math.min(record[FIELD.life], 1 / drag) : record[FIELD.life] * 0.5;
  return record[FIELD.z] + record[FIELD.velocityZ] * travel;
}

function thinned(list: Record20[], { share, puff }: Thinning): Record20[] {
  return list
    .filter((record, i) => hash(i * 1.7 + 0.3) < share[kindOf(record)])
    .map((record) => {
      if (kindOf(record) !== DUST_KIND.puff) return record;
      const copy = [...record];
      copy[FIELD.size] *= puff.size;
      copy[FIELD.size2] *= puff.size;
      copy[FIELD.opacity] = Math.min(puff.maxOpacity, copy[FIELD.opacity] * puff.opacity);
      return copy;
    });
}

function geometryOf(list: Record20[]): PlaneGeometry {
  const geometry = new PlaneGeometry(1, 1);
  DUST_ATTRIBUTES.forEach((name, j) => {
    const values = new Float32Array(list.length * 4);
    list.forEach((record, i) => values.set(record.slice(j * 4, j * 4 + 4), i * 4));
    geometry.setAttribute(name, new InstancedBufferAttribute(values, 4));
  });
  return geometry;
}

export interface ParticlesUnit {
  mesh: InstancedMesh;
  update(state: AssemblyState): void;
}

export function buildParticles(
  context: PartContext,
  cells: readonly Cell[],
  clods: readonly Clod[],
): ParticlesUnit {
  const list = new DustList();
  trickleDust(list, cells);
  cloudDust(list, cells, clods, { haze: !context.software });
  const all = records(list).sort((a, b) => depthKey(a) - depthKey(b));
  const kept = thinned(all, context.software ? SOFTWARE_THINNING : GPU_THINNING);
  const colours = dustColours();
  const uniforms = {
    uPhase: { value: 0 },
    uTrickle: { value: 0 },
    uClearY: { value: CLEAR_Y[0][1] },
    uStretch: { value: STREAK_EXPOSURE_S },
    uWind: { value: WIND },
    uSun: { value: SUN_DIRECTION },
    uWall: { value: [HALF, TOP] },
    uBox: { value: [HALF - 0.5, TOP, LENGTH, FLOOR] },
    uFloor: { value: FLOOR },
    uMap: { value: context.tracker.track(new CanvasTexture(paintDustAtlas())) },
    uLit: { value: colours.lit },
    uShade: { value: colours.shade },
    uSky: { value: colours.sky },
    uGrain: { value: colours.grain },
  };
  const material = new ShaderMaterial({
    uniforms,
    vertexShader: DUST_VERTEX,
    fragmentShader: DUST_FRAGMENT,
    defines: context.software ? { CHEAP: '' } : {},
    transparent: true,
    depthWrite: false,
    clipping: true,
  });
  const mesh = instancedOf(
    context,
    geometryOf(kept),
    registered(context, UNDIMMED_GROUP, material),
    kept.length,
  );
  mesh.frustumCulled = false;
  mesh.renderOrder = 2;
  return {
    mesh,
    update(state) {
      const s = state.phase;
      uniforms.uPhase.value = s;
      uniforms.uTrickle.value = smooth(TRICKLE_RAMP_S[0], TRICKLE_RAMP_S[1], s);
      uniforms.uClearY.value = sample(CLEAR_Y, s);
    },
  };
}
