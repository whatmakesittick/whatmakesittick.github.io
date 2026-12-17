import type { ThrustReading } from '../ids';
import {
  ADVANCE_MM_PER_MIN,
  BUOYANT_KN_M3,
  CUTTING_MN,
  FACE_AREA_M2,
  FRICTION_FACTOR,
  SKIN_AREA_M2,
} from './constants';
import { axisYAt, surfaceAt } from './route';

const KN_PER_MN = 1000;

export function faceForceMn(faceKpa: number): number {
  return (faceKpa * FACE_AREA_M2) / KN_PER_MN;
}

export function skinFrictionMn(distance: number): number {
  const groundAbove = surfaceAt(distance).groundY - axisYAt(distance);
  return (FRICTION_FACTOR * BUOYANT_KN_M3 * groundAbove * SKIN_AREA_M2) / KN_PER_MN;
}

export function cuttingMn(advanceMmPerMin: number): number {
  return (CUTTING_MN * advanceMmPerMin) / ADVANCE_MM_PER_MIN;
}

export function thrustAt(
  faceKpa: number,
  distance: number,
  advanceMmPerMin: number,
  pushing: boolean,
  inGround: number,
): ThrustReading {
  const faceMn = faceForceMn(faceKpa);
  const frictionMn = pushing ? skinFrictionMn(distance) * inGround : 0;
  const cutting = pushing ? cuttingMn(advanceMmPerMin) : 0;
  return { faceMn, frictionMn, cuttingMn: cutting, totalMn: faceMn + frictionMn + cutting };
}
