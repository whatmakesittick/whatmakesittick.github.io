import { FULL_TURN, smoothstep } from '@core/math';
import type { Steps } from '@core/scene/pacing';
import { CYCLE_SECONDS, TABLE_STEP_S, clockAt, motionAt } from '../../../model/motion';
import { LOOK } from './constants';

const BISECTION_STEPS = 40;
const SECONDS_PER_MINUTE = 60;
const TABLE_CHUNK = 600;

export interface DiscLook {
  blur: number;
  blades: number;
  smear: number;
  smearLength: number;
}

export function phaseFromClock(clock: number): number {
  let low = 0;
  let high = CYCLE_SECONDS;
  for (let i = 0; i < BISECTION_STEPS; i += 1) {
    const middle = (low + high) / 2;
    if (clockAt(middle) < clock) low = middle;
    else high = middle;
  }
  return (low + high) / 2;
}

export function visualRpm(rpm: number): number {
  return LOOK.visualRpmCap * (1 - Math.exp(-Math.max(rpm, 0) / LOOK.visualRpmCap));
}

export function radiansPerSecond(rpm: number): number {
  return (visualRpm(rpm) * FULL_TURN) / SECONDS_PER_MINUTE;
}

export function* spinTable(): Steps<Float64Array> {
  const count = Math.ceil(CYCLE_SECONDS / TABLE_STEP_S) + 1;
  const table = new Float64Array(count);
  let previous = radiansPerSecond(motionAt(0).rpm);
  for (let i = 1; i < count; i += 1) {
    const rate = radiansPerSecond(motionAt(i * TABLE_STEP_S).rpm);
    table[i] = table[i - 1] + ((previous + rate) / 2) * TABLE_STEP_S;
    previous = rate;
    if (i % TABLE_CHUNK === 0) yield;
  }
  return table;
}

export function spinAt(table: Float64Array, phase: number): number {
  const position = Math.min(Math.max(phase, 0) / TABLE_STEP_S, table.length - 1);
  const index = Math.min(Math.floor(position), table.length - 2);
  const share = position - index;
  return table[index] + (table[index + 1] - table[index]) * share;
}

export function ghostAt(phase: number): number {
  return ((phase * LOOK.ghostDegPerSecond) / 360) * FULL_TURN;
}

export function discLook(
  rpm: number,
  out: DiscLook = { blur: 0, blades: 0, smear: 0, smearLength: 0 },
): DiscLook {
  const blur = smoothstep(rpm, LOOK.blurFrom, LOOK.blurTo);
  const moving = smoothstep(rpm, 0, LOOK.spinUpRpm);
  const band = 4 * blur * (1 - blur);
  out.blur = blur;
  out.blades = 1 - blur;
  out.smear = moving * (LOOK.smearResidual + (1 - LOOK.smearResidual) * band) * (1 - blur * blur);
  out.smearLength = LOOK.smearShort + (LOOK.smearLong - LOOK.smearShort) * blur;
  return out;
}
