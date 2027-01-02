import { clamp, lerp, smoothstep } from '@core/math';
import type { Pair } from '../constants';

export interface StormState {
  readonly shearMs: number;
  readonly baseM: number;
  readonly topM: number;
  readonly anvilM: number;
  readonly rain: number;
  readonly veil: number;
  readonly wall: number;
  readonly slot: number;
  readonly glass: number;
  readonly flashes: number;
  readonly clearing: number;
  readonly curtain: number;
  readonly gathered: number;
}

export interface FunnelState {
  readonly reach: number;
  readonly footWideM: number;
  readonly topWideM: number;
  readonly ringWideM: number;
  readonly foot: Pair;
  readonly bend: Pair;
  readonly rope: number;
  readonly torn: number;
  readonly hollow: number;
  readonly body: number;
  readonly split: number;
  readonly broken: number;
  readonly windMs: number;
}

export interface DustState {
  readonly amount: number;
  readonly wideM: number;
  readonly highM: number;
}

export interface AirState {
  readonly warm: number;
  readonly cool: number;
  readonly ring: number;
  readonly sinking: number;
}

export interface SunState {
  readonly azimuthDeg: number;
  readonly elevationDeg: number;
}

export interface SkyState {
  readonly storm: StormState;
  readonly funnel: FunnelState;
  readonly dust: DustState;
  readonly air: AirState;
  readonly sun: SunState;
}

export const MATURE: SkyState = {
  storm: {
    shearMs: 30,
    baseM: 1050,
    topM: 12_600,
    anvilM: 27_000,
    rain: 1,
    veil: 0.35,
    wall: 1,
    slot: 1,
    glass: 0,
    flashes: 0,
    clearing: 0,
    curtain: 0,
    gathered: 0,
  },
  funnel: {
    reach: 1,
    footWideM: 155,
    topWideM: 580,
    ringWideM: 400,
    foot: [-90, 110],
    bend: [30, -20],
    rope: 0,
    torn: 0.6,
    hollow: 0.55,
    body: 1,
    split: 0,
    broken: 0,
    windMs: 62,
  },
  dust: { amount: 0.3, wideM: 420, highM: 90 },
  air: { warm: 0, cool: 0, ring: 0, sinking: 0 },
  sun: { azimuthDeg: 256, elevationDeg: 47 },
};

export const HEAD: Pair = [0, 0];
export const WALL = { wideM: 1150, dropM: 400 } as const;

const TURNING_SHEAR_MS = { from: 11, full: 23 } as const;
const WALL_OVER_TOP = 0.95;
const BELOW_GROUND_M = -180;
export const TURN_PER_S = 0.0104;
export const LOW_TURN_PER_S = 0.0132;
const RISE_MS = 9;

export function supercellShare({ shearMs }: StormState): number {
  return smoothstep(shearMs, TURNING_SHEAR_MS.from, TURNING_SHEAR_MS.full);
}

export function wallDropM({ storm }: SkyState): number {
  return Math.min(WALL.dropM * storm.wall * supercellShare(storm), storm.baseM * 0.5);
}

export function wallWideM({ funnel }: SkyState): number {
  return Math.max(WALL.wideM, funnel.topWideM * WALL_OVER_TOP);
}

export function funnelTopM(state: SkyState): number {
  return state.storm.baseM - wallDropM(state) * 0.6;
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
