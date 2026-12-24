import { smoothstep } from '@core/math';
import type { TurningId } from '../ids';
import type { Side } from './layout';
import { trackAngle } from './orbit';
import { phaseAt } from './phases';

const PARKED = 0;
const LOOP_A_TURNS = { from: 61, settled: 63, parks: 73.5, parked: 74.5 } as const;
const EASE_UNITS = 1;

function whileLoopAHelps(phase: number): number {
  const { from, settled, parks, parked } = LOOP_A_TURNS;
  return smoothstep(phase, from, settled) * (1 - smoothstep(phase, parks, parked));
}

const FIRST_WALK = 75;
const RESTART = 115;

function outsideTheWalks(phase: number): number {
  return (
    1 -
    smoothstep(phase, FIRST_WALK - EASE_UNITS, FIRST_WALK) *
      (1 - smoothstep(phase, RESTART, RESTART + EASE_UNITS))
  );
}

export function jointAngle(side: Side, phase: number, turning: TurningId): number {
  if (turning === 'on') return trackAngle(phase) * outsideTheWalks(phase);
  if (side === 'port' || phaseAt(phase) !== 'shift') return PARKED;
  return trackAngle(phase) * whileLoopAHelps(phase);
}
