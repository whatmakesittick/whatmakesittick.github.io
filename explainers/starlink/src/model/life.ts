import { clamp, easeInOutCubic, lerp, smoothstep } from '@core/math';
import type { LifeReading, StageId } from '../ids';
import { STAGES, shareOf, stageAt } from './clock';
import { ORBIT_HEIGHT_KM } from './scale';

export const RELEASE_HEIGHT_KM = 300;

const RODS_LET_GO = 0.35;
const CLIMB_FROM_X = -1.8;
const UNFOLDED_AT = 0.25;
const CLIMB_BURN = { from: 0.2, full: 0.3, fading: 0.92 } as const;
const PULSE_HALF_WIDTH = 0.07;
const LIFTS_AT = [0.2, 0.5, 0.8] as const;
const DODGE_AT = 0.18;
const DEBRIS = { from: 0.25, for: 0.5 } as const;
const STEP_ASIDE = { units: 0.25, from: 0.1, full: 0.4, returning: 0.75 } as const;
const LOWERS_AT = [0.1, 0.25, 0.4] as const;
const FALL = { km: 400, landsAt: 0.95, forward: 2.3 } as const;
const HEAT_KM = { full: 85, none: 125 } as const;
const BURNING_OUT = { from: 0.88, to: 0.96 } as const;

type Moving = Omit<LifeReading, 'stage' | 'share'>;

const AT_REST: Moving = {
  heightKm: ORBIT_HEIGHT_KM,
  x: 0,
  aside: 0,
  spread: 0,
  unfold: 1,
  thrust: 0,
  air: 0,
  debris: 0,
  heat: 0,
  burnt: 0,
};

function pulse(share: number, centre: number): number {
  return 1 - smoothstep(Math.abs(share - centre), 0, PULSE_HALF_WIDTH);
}

function pulses(share: number, centres: readonly number[]): number {
  return Math.max(...centres.map((centre) => pulse(share, centre)));
}

function launch(share: number): Partial<Moving> {
  return {
    heightKm: RELEASE_HEIGHT_KM,
    spread: smoothstep(share, RODS_LET_GO, 1),
    unfold: 0,
  };
}

function climb(share: number): Partial<Moving> {
  const way = easeInOutCubic(share);
  const { from, full, fading } = CLIMB_BURN;
  return {
    heightKm: lerp(RELEASE_HEIGHT_KM, ORBIT_HEIGHT_KM, way),
    x: lerp(CLIMB_FROM_X, 0, way),
    unfold: smoothstep(share, 0, UNFOLDED_AT),
    thrust: smoothstep(share, from, full) * (1 - smoothstep(share, fading, 1)),
  };
}

function work(share: number): Partial<Moving> {
  return { thrust: pulses(share, LIFTS_AT), air: 1 };
}

function dodge(share: number): Partial<Moving> {
  const { units, from, full, returning } = STEP_ASIDE;
  return {
    thrust: pulse(share, DODGE_AT),
    aside: units * smoothstep(share, from, full) * (1 - smoothstep(share, returning, 1)),
    debris: clamp((share - DEBRIS.from) / DEBRIS.for, 0, 1),
  };
}

function fall(share: number): Partial<Moving> {
  const way = Math.min(1, share / FALL.landsAt);
  const heightKm = ORBIT_HEIGHT_KM - (FALL.km * (1 - Math.cos(Math.PI * way))) / 2;
  return {
    heightKm,
    x: FALL.forward * way * way,
    thrust: pulses(share, LOWERS_AT),
    heat: 1 - smoothstep(heightKm, HEAT_KM.full, HEAT_KM.none),
    burnt: smoothstep(share, BURNING_OUT.from, BURNING_OUT.to),
  };
}

const MOTIONS: Readonly<Record<StageId, (share: number) => Partial<Moving>>> = {
  launch,
  climb,
  work,
  dodge,
  fall,
};

export function readLife(phase: number): LifeReading {
  const stage = stageAt(phase);
  const share = shareOf(STAGES[stage], phase);
  return { stage, share, ...AT_REST, ...MOTIONS[stage](share) };
}
