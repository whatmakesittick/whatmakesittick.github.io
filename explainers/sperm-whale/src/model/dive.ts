import { smoothstep, toRadians } from '@core/math';
import type { BlowReading, DiveReading } from '../ids';
import { CHASE_ROLL_DEG, HUNT_ROLL_DEG, chaseAt, chaseRollShare } from './chases';
import { gaitAt } from './gait';
import { depthAt, headingAt, pitchAt, speedAt, verticalSpeedAt } from './profile';
import { clickGapAt, soundAt } from './sound';
import { CYCLE_S, PHASE_SECONDS, phaseAt, realSeconds } from './timeMap';

export const BLOW_INTERVAL_S = 13;
export const BLOW_COUNT = 42;
export const BLOW_DURATION_S = 4;
export const FIRST_BLOW_REL_S = -3;
export const FLUKE_UP_AFTER_START_S = 12;
export const ROLL_RAMP_S = 60;

interface PathSample {
  x: number;
  z: number;
  travelled: number;
}

const PATH_STEP_S = 1;

function buildPath(): readonly PathSample[] {
  const samples: PathSample[] = [{ x: 0, z: 0, travelled: 0 }];
  for (let step = 0; step < CYCLE_S / PATH_STEP_S; step += 1) {
    const middle = (step + 0.5) * PATH_STEP_S;
    const speed = speedAt(middle);
    const horizontal = speed * Math.cos(pitchAt(middle)) * PATH_STEP_S;
    const heading = headingAt(middle);
    const last = samples[samples.length - 1];
    samples.push({
      x: last.x + horizontal * Math.cos(heading),
      z: last.z + horizontal * Math.sin(heading),
      travelled: last.travelled + speed * PATH_STEP_S,
    });
  }
  return samples;
}

let pathTable: readonly PathSample[] | null = null;

function path(): readonly PathSample[] {
  pathTable ??= buildPath();
  return pathTable;
}

export function pathAt(seconds: number): PathSample {
  const table = path();
  const position = Math.min(Math.max(seconds, 0), CYCLE_S) / PATH_STEP_S;
  const index = Math.min(Math.floor(position), table.length - 2);
  const share = position - index;
  const from = table[index];
  const to = table[index + 1];
  return {
    x: from.x + (to.x - from.x) * share,
    z: from.z + (to.z - from.z) * share,
    travelled: from.travelled + (to.travelled - from.travelled) * share,
  };
}

export function exitPoint(): { x: number; z: number } {
  const end = pathAt(CYCLE_S);
  return { x: end.x, z: end.z };
}

export function groupAt(seconds: number): { x: number; z: number } {
  const { start, end } = PHASE_SECONDS.hunt;
  const share = smoothstep(seconds, start, end);
  const exit = exitPoint();
  return { x: exit.x * share, z: exit.z * share };
}

export function blowTimes(): number[] {
  return Array.from({ length: BLOW_COUNT }, (_, k) => FIRST_BLOW_REL_S + k * BLOW_INTERVAL_S);
}

export function blowAt(seconds: number): BlowReading | null {
  const relative = seconds >= CYCLE_S + FIRST_BLOW_REL_S ? seconds - CYCLE_S : seconds;
  const times = blowTimes();
  const index = times.findIndex((time) => relative >= time && relative < time + BLOW_DURATION_S);
  if (index < 0) return null;
  return { index, progress: (relative - times[index]) / BLOW_DURATION_S };
}

function huntWeight(seconds: number): number {
  const { start, end } = PHASE_SECONDS.hunt;
  const rise = smoothstep(seconds, start, start + ROLL_RAMP_S);
  return rise * (1 - smoothstep(seconds, end - ROLL_RAMP_S, end));
}

export function rollAt(seconds: number): number {
  const base = toRadians(HUNT_ROLL_DEG) * huntWeight(seconds);
  const chase = toRadians(CHASE_ROLL_DEG - HUNT_ROLL_DEG) * chaseRollShare(seconds);
  return base + chase;
}

export function diveAt(units: number): DiveReading {
  const seconds = realSeconds(units);
  const sound = soundAt(seconds);
  const place = pathAt(seconds);
  return {
    units,
    seconds,
    diveSeconds: Math.max(0, seconds - PHASE_SECONDS.descend.start),
    phase: phaseAt(units),
    depthM: depthAt(seconds),
    verticalMs: verticalSpeedAt(seconds),
    speedMs: speedAt(seconds),
    travelledM: place.travelled,
    x: place.x,
    z: place.z,
    headingRad: headingAt(seconds),
    pitchRad: pitchAt(seconds),
    rollRad: rollAt(seconds),
    gait: gaitAt(seconds),
    sound,
    clickGapS: clickGapAt(sound),
    chase: chaseAt(seconds),
    blow: blowAt(seconds),
    group: groupAt(seconds),
  };
}
