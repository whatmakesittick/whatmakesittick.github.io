import { clamp, lerp } from '@core/math';
import type { Pair } from '../constants';

export interface StormState {
  readonly age: number;
  readonly lean: number;
  readonly baseM: number;
  readonly topM: number;
  readonly anvilM: number;
  readonly rain: number;
}

export interface FunnelState {
  readonly reach: number;
  readonly footM: number;
  readonly headM: number;
  readonly foot: Pair;
  readonly bend: Pair;
  readonly rope: number;
  readonly torn: number;
  readonly hollow: number;
  readonly vortices: number;
  readonly ring: number;
  readonly windMs: number;
}

export interface DustState {
  readonly amount: number;
  readonly wideM: number;
  readonly highM: number;
}

export interface SkyState {
  readonly storm: StormState;
  readonly funnel: FunnelState;
  readonly dust: DustState;
}

export const MATURE: SkyState = {
  storm: { age: 1, lean: 0.24, baseM: 1150, topM: 12_300, anvilM: 27_000, rain: 1 },
  funnel: {
    reach: 1,
    footM: 62,
    headM: 330,
    foot: [-150, 130],
    bend: [40, -20],
    rope: 0,
    torn: 0.7,
    hollow: 0.55,
    vortices: 1,
    ring: 0.62,
    windMs: 75,
  },
  dust: { amount: 1, wideM: 200, highM: 130 },
};

export const HEAD: Pair = [0, 0];
export const WALL = { wideM: 1050, dropM: 330 } as const;

const BELOW_GROUND_M = -180;
const TURN_PER_S = 0.006;
export const LOW_TURN_PER_S = 0.0132;
const RISE_MS = 9;

export function funnelTopM({ storm }: SkyState): number {
  return storm.baseM - WALL.dropM * 0.75;
}

export function funnelTipM(state: SkyState): number {
  return lerp(funnelTopM(state), BELOW_GROUND_M, clamp(state.funnel.reach, 0, 1));
}

export function stormTurn(seconds: number): number {
  return seconds * TURN_PER_S;
}

export function stormRise(seconds: number): number {
  return seconds * RISE_MS;
}
