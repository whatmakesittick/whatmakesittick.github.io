import { clamp, lerp } from '@core/math';
import type { LayerId, SoilId, SurfaceReading } from '../ids';
import { CUT_RADIUS_M } from './constants';

export const D_START = 6000;
export const VERTICAL_CURVE_M = 300;
export const PROFILE: readonly (readonly [distance: number, axisY: number])[] = [
  [6000, -81.3],
  [5200, -81.3],
  [1875, -44],
  [250, -16.7],
  [0, -16.7],
];
export const SURFACE = {
  riverY: 0,
  bedY: -15,
  bedFlatFrom: 2600,
  waterEdge: 2100,
  bankY: 1,
  leveeFrom: 1700,
  leveeTo: 1650,
  leveeCrestY: 8,
  leveeCrestHalf: 5,
  levee: 1675,
  landY: 3,
  waterTableY: 1,
} as const;
export const LAYER_TOPS = { silt: -6, deep: -35 } as const;
export const LAYER_SOIL: Readonly<Record<Exclude<LayerId, 'deep'>, SoilId>> = {
  crust: 'clay',
  silt: 'silt',
};
const GRADE_STEP_M = 0.5;

function segmentGrade(index: number): number {
  const [d0, y0] = PROFILE[index];
  const [d1, y1] = PROFILE[index + 1];
  return (y1 - y0) / (d0 - d1);
}

function linearAxisY(distance: number): number {
  const first = PROFILE[0];
  const last = PROFILE[PROFILE.length - 1];
  if (distance >= first[0]) return first[1];
  if (distance <= last[0]) return last[1];
  const index = PROFILE.findIndex(([d], i) => distance <= d && distance >= PROFILE[i + 1][0]);
  const [d0, y0] = PROFILE[index];
  const [d1, y1] = PROFILE[index + 1];
  return lerp(y0, y1, (d0 - distance) / (d0 - d1));
}

function cornerOffset(distance: number, index: number): number {
  const half = VERTICAL_CURVE_M / 2;
  const reach = half - Math.abs(distance - PROFILE[index][0]);
  if (reach <= 0) return 0;
  const change = segmentGrade(index) - segmentGrade(index - 1);
  return (change * reach * reach) / (2 * VERTICAL_CURVE_M);
}

export function axisYAt(distance: number): number {
  let y = linearAxisY(distance);
  for (let index = 1; index < PROFILE.length - 1; index += 1) y += cornerOffset(distance, index);
  return y;
}

export function gradeAt(distance: number): number {
  return (axisYAt(distance - GRADE_STEP_M) - axisYAt(distance + GRADE_STEP_M)) / (2 * GRADE_STEP_M);
}

function leveeY(distance: number): number {
  const fromCrest = Math.abs(distance - SURFACE.levee) - SURFACE.leveeCrestHalf;
  const foot = distance > SURFACE.levee ? SURFACE.bankY : SURFACE.landY;
  const slopeLength = (SURFACE.leveeFrom - SURFACE.leveeTo) / 2 - SURFACE.leveeCrestHalf;
  return lerp(SURFACE.leveeCrestY, foot, clamp(fromCrest / slopeLength, 0, 1));
}

export function surfaceAt(distance: number): SurfaceReading {
  if (distance > SURFACE.waterEdge) {
    const share = clamp(
      (distance - SURFACE.waterEdge) / (SURFACE.bedFlatFrom - SURFACE.waterEdge),
      0,
      1,
    );
    return {
      kind: 'river',
      groundY: lerp(SURFACE.riverY, SURFACE.bedY, share),
      waterY: SURFACE.riverY,
    };
  }
  if (distance > SURFACE.leveeFrom) return { kind: 'bank', groundY: SURFACE.bankY, waterY: null };
  if (distance >= SURFACE.leveeTo)
    return { kind: 'levee', groundY: leveeY(distance), waterY: null };
  return { kind: 'land', groundY: SURFACE.landY, waterY: null };
}

export function waterLevelAt(distance: number): number {
  return surfaceAt(distance).waterY ?? SURFACE.waterTableY;
}

export function layerAt(y: number): LayerId {
  if (y > LAYER_TOPS.silt) return 'crust';
  if (y > LAYER_TOPS.deep) return 'silt';
  return 'deep';
}

export function faceSoilAt(distance: number, soil: SoilId): SoilId {
  const layer = layerAt(axisYAt(distance));
  return layer === 'deep' ? soil : LAYER_SOIL[layer];
}

export function crownCoverAt(distance: number): number {
  return surfaceAt(distance).groundY - (axisYAt(distance) + CUT_RADIUS_M);
}

export function depthBelowSurface(distance: number): number {
  const { groundY, waterY } = surfaceAt(distance);
  return (waterY ?? groundY) - (axisYAt(distance) - CUT_RADIUS_M);
}
