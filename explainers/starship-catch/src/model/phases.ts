import { PHASE_IDS } from '../ids';
import type { MomentId, PhaseId, VehicleId } from '../ids';
import { BOOSTER_RUN, BOOSTER_STEPS } from './booster';
import { ARM_CLOSE_START_S } from './constants';
import { SHIP_RUN, SHIP_STEPS } from './ship';

export interface PhaseRange {
  start: number;
  end: number;
}

export const BOOSTER_CATCH_S = -BOOSTER_RUN.start;
export const ORBIT = { start: BOOSTER_CATCH_S + BOOSTER_RUN.end, seconds: 3 } as const;
export const ORBIT_GAP = { from: 0.35, to: 0.65 } as const;
export const ORBIT_END_S = ORBIT.start + ORBIT.seconds;
export const SHIP_CATCH_S = ORBIT_END_S - SHIP_RUN.start;
export const CYCLE_SECONDS = SHIP_CATCH_S + SHIP_RUN.end;

export const RUN_STARTS: Readonly<Record<VehicleId, number>> = {
  booster: 0,
  ship: ORBIT_END_S,
};

const booster = (time: number) => BOOSTER_CATCH_S + time;
const ship = (time: number) => SHIP_CATCH_S + time;

export const MOMENTS: Readonly<Record<MomentId, number>> = {
  relight: booster(BOOSTER_STEPS.relight),
  fiveEngines: booster(BOOSTER_STEPS.five),
  threeEngines: booster(BOOSTER_STEPS.three),
  armsClose: booster(ARM_CLOSE_START_S),
  caught: BOOSTER_CATCH_S,
  flipStart: ship(SHIP_STEPS.flipStart),
  upright: ship(SHIP_STEPS.upright),
  twoEngines: ship(SHIP_STEPS.two),
  shipArmsClose: ship(ARM_CLOSE_START_S),
  shipCaught: SHIP_CATCH_S,
};

const PHASE_STARTS: Readonly<Record<PhaseId, number>> = {
  fall: 0,
  brake: MOMENTS.relight,
  trim: MOMENTS.fiveEngines,
  steer: MOMENTS.threeEngines,
  close: MOMENTS.armsClose,
  hang: MOMENTS.caught,
  orbit: ORBIT.start,
  bellyFlop: ORBIT_END_S,
  flip: ship(SHIP_STEPS.burn),
  approach: MOMENTS.twoEngines,
  shipClose: MOMENTS.shipArmsClose,
  shipHang: MOMENTS.shipCaught,
};

export const PHASE_RANGES = Object.fromEntries(
  PHASE_IDS.map((id, index) => [
    id,
    {
      start: PHASE_STARTS[id],
      end: index < PHASE_IDS.length - 1 ? PHASE_STARTS[PHASE_IDS[index + 1]] : CYCLE_SECONDS,
    },
  ]),
) as Readonly<Record<PhaseId, PhaseRange>>;

export function boosterTime(phase: number): number {
  return phase - BOOSTER_CATCH_S;
}

export function shipTime(phase: number): number {
  return phase - SHIP_CATCH_S;
}

export function orbitShare(phase: number): number {
  return Math.min(Math.max((phase - ORBIT.start) / ORBIT.seconds, 0), 1);
}

export function inOrbit(phase: number): boolean {
  return phase >= ORBIT.start && phase < ORBIT_END_S;
}

export function vehicleAt(phase: number): VehicleId {
  return orbitShare(phase) < ORBIT_GAP.from ? 'booster' : 'ship';
}

export function phaseAt(phase: number): PhaseId {
  const found = PHASE_IDS.find((id) => phase < PHASE_RANGES[id].end);
  return found ?? PHASE_IDS[PHASE_IDS.length - 1];
}
