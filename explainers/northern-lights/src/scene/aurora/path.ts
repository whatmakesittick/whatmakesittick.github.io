import { FULL_TURN, clamp, smoothstep } from '@core/math';
import type { ArcReading, BurstReading } from '../../ids';
import { BEYOND_KM, BREAKUP_UNIT, NEAR_KM } from './constants';
import type { Bend, Form, Sweep } from './forms';

const FINEST_STEPS = { start: 3, end: 7 } as const;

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
type Mood = Pick<BurstReading, 'curl' | 'beads' | 'polewardKm'>;

const BEAD = { km: 50, turn: 0.55 } as const;

interface Part {
  readonly bend: Bend;
  readonly much: number;
}

function partsOf(
  { folds, curls }: Form,
  { fold }: Pick<Shape, 'fold'>,
  { curl }: Pick<Mood, 'curl'>,
): Part[] {
  return [
    ...folds.map((bend) => ({ bend, much: fold })),
    ...curls.map((bend) => ({ bend, much: curl })),
  ];
}

function gainOf(parts: readonly Part[]): number {
  return Math.exp(parts.reduce((sum, { bend, much }) => sum + (bend.turn * much) ** 2, 0) / 4);
}

const SWEPT = { from: 0.3, full: 1 } as const;

const sweptAt = (fold: number) => smoothstep(fold, SWEPT.from, SWEPT.full);

export interface Reach {
  readonly start: number;
  readonly span: number;
  readonly gain: number;
}

export function reachOf(form: Form, shape: Shape, mood: Pick<Mood, 'curl'>): Reach {
  const { fold, eastKm, westKm } = shape;
  const gain = gainOf(partsOf(form, shape, mood));
  const west = westKm + BEYOND_KM + form.sweep.extraKm * sweptAt(fold);
  const start = -Math.asinh((gain * west) / NEAR_KM);
  return { start, span: Math.asinh((gain * (eastKm + BEYOND_KM)) / NEAR_KM) - start, gain };
}

type Spread = Pick<Reach, 'start' | 'span'>;

export function alongAt({ start, span }: Spread, share: number): number {
  return NEAR_KM * Math.sinh(start + span * share);
}

export function shareAt({ start, span }: Spread, along: number): number {
  return (Math.asinh(along / NEAR_KM) - start) / span;
}

function headingAt(
  parts: readonly Part[],
  beads: number,
  along: number,
  step: number,
  unit: number,
) {
  let heading = beads * BEAD.turn * Math.sin((along / BEAD.km) * FULL_TURN);
  for (const { bend, much } of parts) {
    const fine = smoothstep(bend.km / step, FINEST_STEPS.start, FINEST_STEPS.end);
    if (fine * much > 0) heading += fine * much * bendAt(bend, along, unit);
  }
  return heading;
}

const TRAVEL_UNITS = 22;

function sweepAt({ turns }: Sweep, along: number, unit: number): number {
  const since = Math.max(unit - BREAKUP_UNIT, 0);
  const travelled = TRAVEL_UNITS * (1 - Math.exp(-since / TRAVEL_UNITS));
  return turns.reduce((heading, { by, at, over, speed }) => {
    const middle = at + speed * travelled;
    const done = smoothstep(along, middle - over / 2, middle + over / 2);
    return heading + by * (at < 0 ? done - 1 : done);
  }, 0);
}

const STRAY_KM = 60;

const within = (km: number, room: number) => (km > 0 ? room * Math.tanh(km / room) : km);

const QUIET_LIGHT = 0.3;

export function glowAt(
  { glow, sweep }: Form,
  { fold, eastKm, westKm }: Shape,
  along: number,
  unit: number,
): number {
  const away = (along - glow.at - glow.speed * (unit - BREAKUP_UNIT)) / glow.km;
  const heart = 1 - Math.min(fold, 1) * (1 - glow.rest) * (1 - Math.exp(-away * away));
  const beyond =
    Math.max(along - eastKm, -westKm - sweep.extraKm * sweptAt(fold) - along) / BEYOND_KM;
  const kept = 1 - (1 - QUIET_LIGHT) * smoothstep(beyond, -0.3, 0.35);
  return heart * kept * smoothstep(beyond, 1, 0.4);
}

export function layPath(form: Form, shape: Shape, mood: Mood, unit: number, into: Path): void {
  const { along, east, north } = into;
  const last = along.length - 1;
  const reach = reachOf(form, shape, mood);
  for (let index = 0; index <= last; index += 1) along[index] = alongAt(reach, index / last);
  const middle = clamp(Math.round(shareAt(reach, 0) * last), 1, last - 1);
  const parts = partsOf(form, shape, mood);
  const swept = sweptAt(shape.fold);
  east[middle] = along[middle];
  north[middle] = 0;
  const leant = [0, 0];
  const walk = (from: number, to: number) => {
    const step = along[to] - along[from];
    const at = (along[from] + along[to]) / 2;
    const sweep = swept * sweepAt(form.sweep, at, unit);
    const heading = sweep + headingAt(parts, mood.beads, at, Math.abs(step), unit);
    east[to] = east[from] + step * Math.cos(heading);
    north[to] = north[from] + step * Math.sin(heading);
    leant[to < middle ? 0 : 1] += step * Math.sin(sweep);
  };
  for (let index = middle; index < last; index += 1) walk(index, index + 1);
  for (let index = middle; index > 0; index -= 1) walk(index, index - 1);
  const room = mood.polewardKm + STRAY_KM - shape.northKm;
  const [west, far] = [north[0] - leant[0], north[last] - leant[1]];
  for (let index = 0; index <= last; index += 1) {
    const pull =
      index < middle
        ? west * (along[index] / along[0]) ** 2
        : far * (along[index] / along[last]) ** 2;
    north[index] = shape.northKm + within(north[index] - pull, room);
  }
}
