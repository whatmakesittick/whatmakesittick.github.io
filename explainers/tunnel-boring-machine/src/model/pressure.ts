import { clamp } from '@core/math';
import type { FaceResponse, FaceState, SoilId } from '../ids';
import {
  BUOYANT_KN_M3,
  CUT_DIAMETER_M,
  CUT_RADIUS_M,
  DAUB,
  EARTH_K,
  RESPONSE_SPAN,
  SLURRY_KPA_PER_M,
  UNIT_WEIGHT_KN_M3,
  WATER_KPA_PER_M,
  WORKING_SHARE,
} from './constants';
import { axisYAt, crownCoverAt, faceSoilAt, surfaceAt, waterLevelAt } from './route';

export interface SupportWindow {
  waterKpa: number;
  minKpa: number;
  maxKpa: number;
  workingKpa: number;
}

export function waterKpa(distance: number): number {
  return WATER_KPA_PER_M * (waterLevelAt(distance) - axisYAt(distance));
}

export function earthKpa(distance: number, soil: SoilId): number {
  const height = Math.min(crownCoverAt(distance), CUT_DIAMETER_M);
  return EARTH_K[faceSoilAt(distance, soil)] * BUOYANT_KN_M3 * height;
}

export function coverWeightKpa(distance: number): number {
  const { groundY, waterY } = surfaceAt(distance);
  const water = waterY === null ? 0 : WATER_KPA_PER_M * (waterY - groundY);
  return water + UNIT_WEIGHT_KN_M3 * crownCoverAt(distance);
}

export function supportWindow(distance: number, soil: SoilId): SupportWindow {
  const water = waterKpa(distance);
  const minKpa = DAUB.water * water + DAUB.earth * earthKpa(distance, soil);
  const maxKpa = DAUB.cover * coverWeightKpa(distance) + SLURRY_KPA_PER_M * CUT_RADIUS_M;
  return {
    waterKpa: water,
    minKpa,
    maxKpa,
    workingKpa: supportKpa({ minKpa, maxKpa }, WORKING_SHARE),
  };
}

export function supportKpa(
  window: Pick<SupportWindow, 'minKpa' | 'maxKpa'>,
  share: number,
): number {
  return window.minKpa + share * (window.maxKpa - window.minKpa);
}

export function faceResponse(share: number): FaceResponse {
  return {
    inflow: clamp(-share / RESPONSE_SPAN, 0, 1),
    blowout: clamp((share - 1) / RESPONSE_SPAN, 0, 1),
  };
}

export function faceState(share: number, released: boolean, open: boolean): FaceState {
  if (open) return 'open';
  if (released) return 'released';
  if (share < 0) return 'low';
  return share > 1 ? 'high' : 'inside';
}
