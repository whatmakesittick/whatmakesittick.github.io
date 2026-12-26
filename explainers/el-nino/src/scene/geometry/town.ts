import { PIURA, eastCoastX } from '../../model/layout';
import { latToZ, zToLat } from '../../model/scale';

const INLAND = 0.52;
const Z = latToZ(PIURA[1]);

export const TOWN = {
  x: eastCoastX(zToLat(Z)) + INLAND,
  y: 0.15,
  z: Z,
  flat: 0.36,
  fades: 0.62,
} as const;

export function townDistance(x: number, z: number): number {
  return Math.hypot(x - TOWN.x, z - TOWN.z);
}
