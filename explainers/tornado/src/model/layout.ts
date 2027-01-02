import { smoothstep } from '@core/math';
import type { Plan } from '../ids';
import { smoothCurve } from './tables';

export const STORM_BOX = {
  x: [-17_000, 45_000],
  y: [-300, 16_000],
  z: [-24_000, 16_000],
} as const;

export const HEAD: Plan = [0, 0];

export const TOWER = { at: [1550, -1750] as Plan, radiusM: 3300 } as const;

export const WIND_ALOFT: Plan = [0.955, -0.296];

export const WALL_CLOUD = { radiusM: 1150, dropM: 400, mostShare: 0.5, funnelShare: 0.6 } as const;

export const BELOW_GROUND_M = -180;

export const HIGHWAY_AT: Plan = [-1001.5, 1600];

export const ROADSIDE_AT: Plan = [-1065.3, 1721.2];

export const RING_FROM: Plan = [3050, 5283];

export const TRUCK_AT: Plan = [-581.8, 853];

export const HOUSE_AT: Plan = [210, 330];

const LAND_CEILING = smoothCurve([
  [0, 28],
  [1000, 32],
  [1500, 42],
  [2500, 55],
  [3500, 70],
  [5000, 115],
  [8000, 165],
  [20_000, 270],
  [35_000, 380],
  [60_000, 560],
  [90_000, 900],
]);

export function landCeilingM(x: number, z: number): number {
  return LAND_CEILING(Math.hypot(x, z));
}

const INTO_THE_TOWER = { from: 800, to: 5000 } as const;

export function stormAxisAt(lean: number, baseM: number, heightM: number): Plan {
  const into = smoothstep(heightM, INTO_THE_TOWER.from, INTO_THE_TOWER.to);
  const drift = lean * Math.max(0, heightM - baseM);
  return [
    HEAD[0] + (TOWER.at[0] + WIND_ALOFT[0] * drift - HEAD[0]) * into,
    HEAD[1] + (TOWER.at[1] + WIND_ALOFT[1] * drift - HEAD[1]) * into,
  ];
}
