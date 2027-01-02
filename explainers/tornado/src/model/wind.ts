import type { Plan } from '../ids';
import { smoothCurve } from './tables';

export const SHEAR_RANGE = { min: 5, max: 35, step: 1 } as const;
export const DAY_SHEAR_MS = 30;
export const SHEAR_TOP_M = 6000;
export const ARROW_M_PER_MS = 145;
export const LADDER_HEIGHTS_M = [200, 1000, 3000, 6000, 9000, 12_000] as const;

const GROUND_WIND: Plan = [-1.5, 0];

const EAST = smoothCurve([
  [0, GROUND_WIND[0]],
  [500, -3.1],
  [1000, 0],
  [3000, 9.7],
  [4000, 18.7],
  [6000, 29],
  [8000, 34],
  [11_000, 40],
]);

const NORTH = smoothCurve([
  [0, 0],
  [500, 7.4],
  [1000, 10],
  [3000, 4],
  [4000, 3.3],
  [6000, 0],
]);

export interface WindArrow {
  readonly heightM: number;
  readonly along: Plan;
  readonly speedMs: number;
}

export function windAt(heightM: number, shearMs: number): Plan {
  const share = shearMs / DAY_SHEAR_MS;
  const [groundX, groundZ] = GROUND_WIND;
  return [
    groundX + (EAST(heightM) - groundX) * share,
    groundZ + (-NORTH(heightM) - groundZ) * share,
  ];
}

export function windLadder(shearMs: number): readonly WindArrow[] {
  return LADDER_HEIGHTS_M.map((heightM) => {
    const along = windAt(heightM, shearMs);
    return { heightM, along, speedMs: Math.hypot(...along) };
  });
}
