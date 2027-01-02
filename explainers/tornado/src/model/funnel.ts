import { clamp, lerp, smoothstep } from '@core/math';
import type { Plan, TornadoReading } from '../ids';
import { BELOW_GROUND_M, HEAD, WALL_CLOUD } from './layout';

export const SPREAD_RANGE = { min: 4, max: 16, step: 0.5 } as const;
export const DAY_SPREAD_C = 8;
export const METRES_PER_DEGREE = 125;

const CORE_RADIUS_M = 200;
const DAY_FOOT_M = 155;
const PULL_M = (DAY_SPREAD_C * METRES_PER_DEGREE) / (1 - (DAY_FOOT_M / 2 / CORE_RADIUS_M) ** 2 / 2);
const HEAD_OVER_FOOT = 1.35;
const WAVE = { m: 70, x: 0.0071, from: 1.3, z: 0.0093 } as const;
const GROWTH = { even: 0.55, late: 0.45, power: 2.4 } as const;
const FLARE = { from: 0.66, wide: 1.15 } as const;

export interface FunnelInAir {
  readonly baseM: number;
  readonly tipM: number;
  readonly reach: number;
  readonly footM: number;
}

export function baseOf(spreadC: number): number {
  return spreadC * METRES_PER_DEGREE;
}

export function wallDropM(baseM: number): number {
  return Math.min(WALL_CLOUD.dropM, baseM * WALL_CLOUD.mostShare);
}

export function headHeightM(baseM: number): number {
  return baseM - wallDropM(baseM) * WALL_CLOUD.funnelShare;
}

export function tipOfReach(baseM: number, reach: number): number {
  return lerp(headHeightM(baseM), BELOW_GROUND_M, reach);
}

export function reachOfTip(baseM: number, tipM: number): number {
  const top = headHeightM(baseM);
  return clamp((top - tipM) / (top - BELOW_GROUND_M), 0, 1);
}

export function cloudRadiusM(loweringM: number): number {
  const share = loweringM / PULL_M;
  if (share >= 1) return 0;
  if (share > 1 / 2) return CORE_RADIUS_M * Math.sqrt(2 * (1 - share));
  return CORE_RADIUS_M / Math.sqrt(2 * share);
}

export function funnelInAir(spreadC: number): FunnelInAir {
  const baseM = baseOf(spreadC);
  const tipM = baseM - PULL_M;
  return { baseM, tipM, reach: reachOfTip(baseM, tipM), footM: 2 * cloudRadiusM(baseM) };
}

export function headOf(dayHeadM: number, footM: number): number {
  return Math.max(dayHeadM, footM * HEAD_OVER_FOOT);
}

export function touchesGround({ tipM, body }: Pick<TornadoReading, 'tipM' | 'body'>): boolean {
  return tipM <= 0 && body > 1 / 2;
}

export function funnelAxisAt(
  { foot, bend, rope }: Pick<TornadoReading, 'foot' | 'bend' | 'rope'>,
  baseM: number,
  heightM: number,
): Plan {
  const up = clamp(heightM / headHeightM(baseM), 0, 1);
  const along = up * up * (1.6 - 0.6 * up);
  const out = Math.sin(up * Math.PI);
  const wave = rope * WAVE.m * out;
  return [
    lerp(foot[0], HEAD[0], along) + bend[0] * out + Math.sin(heightM * WAVE.x + WAVE.from) * wave,
    lerp(foot[1], HEAD[1], along) + bend[1] * out + Math.cos(heightM * WAVE.z) * wave,
  ];
}

export function funnelRadiusAt(
  { footM, headM, rope }: Pick<TornadoReading, 'footM' | 'headM' | 'rope'>,
  baseM: number,
  heightM: number,
): number {
  const up = clamp(heightM / headHeightM(baseM), 0, 1);
  const growth = GROWTH.even * up + GROWTH.late * up ** GROWTH.power;
  const flare = smoothstep(up, FLARE.from, 1) ** 2 * (1 - rope);
  return lerp(footM / 2, headM / 2, growth) + (headM / 2) * FLARE.wide * flare;
}
