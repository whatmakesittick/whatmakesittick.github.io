import { FULL_TURN, clamp, toRadians, wrapInto } from '@core/math';
import type { Point, ReactionReading, ReactionStage } from '../ids';
import { PLASMA, cylinderPoint } from './geometry';
import { PHASES, phaseAt } from './phases';
import { FULL_POWER } from './shot';

export const REACTION_PERIOD = 2;
export const MEETING_PHI = toRadians(-10);
export const MEETING_POINT = cylinderPoint(PLASMA.majorRadius, 0, MEETING_PHI);
export const NEUTRON_FLIGHT_M = 3.2;
export const HELIUM_TO_NEUTRON_SPEED = 13 / 51;
export const HELIUM_RADIUS_M = 0.022;

const APPROACH_ENDS = 0.35;
export const MERGE_ENDS = 0.42;
const FADE_FROM = 0.92;
const APPROACH_M = 0.35;
const HELIUM_PITCH = Math.SQRT1_2;
export const BURN_START = (PHASES.find(({ id }) => id === 'burn') ?? PHASES[0]).start;

function alongField(metres: number, outward = 0, up = 0): Point {
  const radius = PLASMA.majorRadius;
  return cylinderPoint(radius + outward, up, MEETING_PHI + metres / radius);
}

function stageAt(share: number): ReactionStage {
  if (share < APPROACH_ENDS) return 'approach';
  return share < MERGE_ENDS ? 'merge' : 'flight';
}

function heliumPoint(travelled: number): Point {
  const turn = (travelled * HELIUM_PITCH) / HELIUM_RADIUS_M;
  return alongField(
    travelled * HELIUM_PITCH,
    HELIUM_RADIUS_M * (1 - Math.cos(turn % FULL_TURN)),
    -HELIUM_RADIUS_M * Math.sin(turn % FULL_TURN),
  );
}

export function reactionAt(phase: number, fusionPower: number): ReactionReading {
  const burning = phaseAt(phase) === 'burn' && fusionPower > 0;
  const share = burning ? wrapInto(phase - BURN_START, REACTION_PERIOD) / REACTION_PERIOD : 0;
  const apart = APPROACH_M * (1 - clamp(share / APPROACH_ENDS, 0, 1));
  const flown = NEUTRON_FLIGHT_M * clamp((share - MERGE_ENDS) / (1 - MERGE_ENDS), 0, 1);
  const fade = clamp((1 - share) / (1 - FADE_FROM), 0, 1);
  return {
    stage: burning ? stageAt(share) : 'idle',
    share,
    strength: burning ? (fade * fusionPower) / FULL_POWER.fusion : 0,
    deuteron: alongField(-apart),
    triton: alongField(apart),
    helium: heliumPoint(flown * HELIUM_TO_NEUTRON_SPEED),
    neutron: cylinderPoint(PLASMA.majorRadius + flown, 0, MEETING_PHI),
  };
}
