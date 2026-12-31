import { FULL_TURN, clamp, smoothstep } from '@core/math';
import type { ArcReading, BurstReading } from '../../ids';
import { BEYOND_KM, BREAKUP_UNIT, NEAR_KM } from './constants';
import type { Bend, Form, Lean } from './forms';

const FINEST_STEPS = { start: 3, end: 7 } as const;
const CALMEST = 0.32;

function bendAt({ km, turn, speed, start, gate }: Bend, along: number, unit: number): number {
  const open = gate
    ? smoothstep(
        Math.sin((along / gate.km) * FULL_TURN + gate.start + gate.speed * unit),
        -0.3,
        0.8,
      )
    : 1;
  return open * turn * Math.sin((along / km) * FULL_TURN + start + speed * unit);
}

export interface Path {
  readonly along: Float64Array;
  readonly east: Float64Array;
  readonly north: Float64Array;
}

export function emptyPath(points: number): Path {
  return {
    along: new Float64Array(points),
    east: new Float64Array(points),
    north: new Float64Array(points),
  };
}

type Shape = Pick<ArcReading, 'fold' | 'eastKm' | 'westKm' | 'northKm'>;
type Mood = Pick<BurstReading, 'curl' | 'beads'>;

const BEAD = { km: 50, turn: 0.55 } as const;

function gainOf({ folds, curls }: Form, fold: number, curl: number): number {
  const spread =
    folds.reduce((sum, { turn }) => sum + (turn * fold) ** 2, 0) +
    curls.reduce((sum, { turn }) => sum + (turn * curl) ** 2 * CALMEST, 0);
  return Math.exp(spread / 4);
}

export interface Reach {
  readonly start: number;
  readonly span: number;
}

export function reachOf(form: Form, { fold, eastKm, westKm }: Shape, { curl }: Mood): Reach {
  const gain = gainOf(form, fold, curl);
  const start = -Math.asinh((gain * (westKm + BEYOND_KM)) / NEAR_KM);
  return { start, span: Math.asinh((gain * (eastKm + BEYOND_KM)) / NEAR_KM) - start };
}

export function alongAt({ start, span }: Reach, share: number): number {
  return NEAR_KM * Math.sinh(start + span * share);
}

export function shareAt({ start, span }: Reach, along: number): number {
  return (Math.asinh(along / NEAR_KM) - start) / span;
}

interface Turn {
  readonly bend: Bend;
  readonly much: number;
}

function turnsOf({ folds, curls }: Form, { fold }: Shape, { curl }: Mood): Turn[] {
  return [
    ...folds.map((bend) => ({ bend, much: fold })),
    ...curls.map((bend) => ({ bend, much: curl })),
  ];
}

function headingAt(
  turns: readonly Turn[],
  beads: number,
  along: number,
  step: number,
  unit: number,
) {
  let heading = beads * BEAD.turn * Math.sin((along / BEAD.km) * FULL_TURN);
  for (const { bend, much } of turns) {
    const fine = smoothstep(bend.km / step, FINEST_STEPS.start, FINEST_STEPS.end);
    if (fine * much > 0) heading += fine * much * bendAt(bend, along, unit);
  }
  return heading;
}

const LEAN_EDGE_KM = 90;

function leanAt({ turn, from, to }: Lean, along: number, fold: number): number {
  const reach = Math.abs(to - from);
  const inside = to < from ? from - along : along - from;
  return (
    turn *
    Math.min(fold, 1) *
    smoothstep(inside, 0, LEAN_EDGE_KM) *
    smoothstep(inside, reach + LEAN_EDGE_KM, reach)
  );
}

const QUIET_LIGHT = 0.3;

export function glowAt(
  { glow }: Form,
  { fold, eastKm, westKm }: Shape,
  east: number,
  unit: number,
): number {
  const away = (east - glow.at - glow.speed * (unit - BREAKUP_UNIT)) / glow.km;
  const heart = 1 - Math.min(fold, 1) * (1 - glow.rest) * (1 - Math.exp(-away * away));
  const beyond = Math.max(east - eastKm, -westKm - east) / BEYOND_KM;
  const kept = 1 - (1 - QUIET_LIGHT) * smoothstep(beyond, -0.3, 0.35);
  return heart * kept * smoothstep(beyond, 1, 0.4);
}

export function layPath(form: Form, shape: Shape, mood: Mood, unit: number, into: Path): void {
  const { along, east, north } = into;
  const last = along.length - 1;
  const reach = reachOf(form, shape, mood);
  for (let index = 0; index <= last; index += 1) along[index] = alongAt(reach, index / last);
  const middle = clamp(Math.round(shareAt(reach, 0) * last), 1, last - 1);
  const turns = turnsOf(form, shape, mood);
  east[middle] = along[middle];
  north[middle] = 0;
  const leant = [0, 0];
  const walk = (from: number, to: number) => {
    const step = along[to] - along[from];
    const at = (along[from] + along[to]) / 2;
    const lean = leanAt(form.lean, at, shape.fold);
    const heading = lean + headingAt(turns, mood.beads, at, Math.abs(step), unit);
    east[to] = east[from] + step * Math.cos(heading);
    north[to] = north[from] + step * Math.sin(heading);
    leant[to < middle ? 0 : 1] += step * Math.sin(lean);
  };
  for (let index = middle; index < last; index += 1) walk(index, index + 1);
  for (let index = middle; index > 0; index -= 1) walk(index, index - 1);
  const [west, far] = [north[0] - leant[0], north[last] - leant[1]];
  for (let index = 0; index <= last; index += 1) {
    const pull =
      index < middle
        ? west * (along[index] / along[0]) ** 2
        : far * (along[index] / along[last]) ** 2;
    north[index] += shape.northKm - pull;
  }
}
