import { easeInOutCubic, clamp, lerp, smoothstep } from '@core/math';
import type { HalfTravel, MachineId, MachineState } from '../ids';
import { HALF_TRAVEL_M } from './geometry';

export const OPENING = { hold: 0.8, move: 2.6, cryostat: 1.2 } as const;

const SHUT_TRAVEL_M = 0.15;
const CLEAR_TRAVEL_M = 2.35;

type Halves = Omit<MachineState, 'ringMask'>;

export interface Opening {
  readonly target: MachineId;
  readonly from: Halves;
  readonly elapsed: number;
}

const REST: Readonly<Record<MachineId, Halves>> = {
  closed: { travel: { near: 0, far: 0 }, nearShare: 1, cryostatShare: 1 },
  parted: {
    travel: { near: HALF_TRAVEL_M, far: HALF_TRAVEL_M },
    nearShare: 1,
    cryostatShare: 0,
  },
  half: { travel: { near: HALF_TRAVEL_M, far: 0 }, nearShare: 0, cryostatShare: 0 },
};

function maskOf(travel: number): number {
  const shut = 1 - smoothstep(travel, 0, SHUT_TRAVEL_M);
  return Math.max(shut, smoothstep(travel, CLEAR_TRAVEL_M, HALF_TRAVEL_M));
}

export function ringMask({ near, far }: HalfTravel): number {
  return Math.min(maskOf(near), maskOf(far));
}

export function settledAt(target: MachineId): Opening {
  return { target, from: REST[target], elapsed: OPENING.move };
}

export function openingFromClosed(target: MachineId): Opening {
  return { target, from: REST.closed, elapsed: -OPENING.hold };
}

export function retarget(opening: Opening, target: MachineId): Opening {
  if (opening.target === target) return opening;
  return { target, from: machineAt(opening), elapsed: 0 };
}

export function easeHalves(opening: Opening, deltaSeconds: number): Opening {
  return { ...opening, elapsed: Math.min(OPENING.move, opening.elapsed + deltaSeconds) };
}

export function isMoving({ elapsed }: Opening): boolean {
  return elapsed < OPENING.move;
}

function cryostatProgress({ target, elapsed }: Opening): number {
  const starts = target === 'closed' ? OPENING.move - OPENING.cryostat : 0;
  return smoothstep(elapsed, starts, starts + OPENING.cryostat);
}

export function machineAt(opening: Opening): MachineState {
  const { from, elapsed } = opening;
  const to = REST[opening.target];
  const share = easeInOutCubic(clamp(elapsed / OPENING.move, 0, 1));
  const travel = {
    near: lerp(from.travel.near, to.travel.near, share),
    far: lerp(from.travel.far, to.travel.far, share),
  };
  return {
    travel,
    nearShare: lerp(from.nearShare, to.nearShare, share),
    cryostatShare: lerp(from.cryostatShare, to.cryostatShare, cryostatProgress(opening)),
    ringMask: ringMask(travel),
  };
}
