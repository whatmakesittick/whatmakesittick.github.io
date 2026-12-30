import { clamp, lerp } from '@core/math';
import type { EventId, Inputs, MomentId, PhaseId, PresetId, Run } from '../ids';
import { circumstancesOf } from './local';
import type { Circumstances } from './local';
import { EVENTS } from './months';
import { COUNTDOWN_RANGE } from './scale';

export const CYCLE = 100;
export const SPEED_RANGE = { min: 0.25, max: 4, step: 0.25, default: 1 } as const;
export const MIDDLE_UNIT = 50;
export const EARLY_UNIT = 26;

export type ClockNode = readonly [unit: number, ut: number];

export interface PhaseSpan {
  readonly id: PhaseId;
  readonly start: number;
  readonly end: number;
}

export type RunInputs = Pick<Inputs, 'sight' | 'event' | 'place' | 'moonKm'>;

export const TARIFA_RUN: Run = { kind: 'local', event: 'aug2', place: 'tarifa', moonKm: null };
export const WORLD_RUN: Run = { kind: 'world', event: 'aug2', place: 'tarifa', moonKm: null };

export function runOf({ sight, event, place, moonKm }: RunInputs): Run {
  if (sight === 'ground') return TARIFA_RUN;
  return sight === 'space'
    ? { kind: 'world', event, place, moonKm: null }
    : { kind: 'local', event, place, moonKm };
}

const HITS = {
  aug2: [
    [0, 27_012],
    [10, 30_208],
    [14, 30_480],
    [26, 31_648],
    [MIDDLE_UNIT, EVENTS.aug2.nearestUt],
    [54, 37_200],
    [74, 40_500],
    [84, 42_000],
    [88, 42_597],
    [CYCLE, 45_792],
  ],
  last: [
    [0, 56_054],
    [20, 61_089],
    [MIDDLE_UNIT, EVENTS.last.nearestUt],
    [72, 66_000],
    [78, 66_553],
    [80, 66_848],
    [CYCLE, 71_879],
  ],
  feb6: [
    [0, 46_775],
    [14, 50_636],
    [MIDDLE_UNIT, EVENTS.feb6.nearestUt],
    [86, 64_528],
    [CYCLE, 68_375],
  ],
} as const satisfies Partial<Record<EventId, readonly ClockNode[]>>;

const MISS_REACH_S = 9000;

function worldNodes(event: EventId): readonly ClockNode[] {
  if (event in HITS) return HITS[event as keyof typeof HITS];
  const middle = EVENTS[event].nearestUt;
  return [
    [0, middle - MISS_REACH_S],
    [MIDDLE_UNIT, middle],
    [CYCLE, middle + MISS_REACH_S],
  ];
}

const EDGE_S = 120;
const AFTER_SUNSET_S = 60;

function localNodes(circumstances: Circumstances): readonly ClockNode[] {
  const { c1, c2, c3, c4, max, margin, sunset } = circumstances;
  const last = (c4 ?? max + MISS_REACH_S) + EDGE_S;
  const end = Math.min(last, sunset === null ? last : Math.max(sunset, max) + AFTER_SUNSET_S);
  const start: ClockNode = [0, (c1 ?? max - MISS_REACH_S) - EDGE_S];
  if (c2 === null || c3 === null) return [start, [MIDDLE_UNIT, max], [CYCLE, end]];
  return [
    start,
    [18, c2 - 600],
    [26, c2 - 60],
    [29, c2 - 12],
    [41, c2],
    [44, c2 + margin],
    [MIDDLE_UNIT, max],
    [56, c3 - margin],
    [59, c3],
    [71, c3 + 12],
    [74, c3 + 60],
    [82, c3 + 600],
    [CYCLE, end],
  ];
}

const clocks = new Map<string, readonly ClockNode[]>();

export function nodesOf({ kind, event, place, moonKm }: Run): readonly ClockNode[] {
  if (kind === 'world') return worldNodes(event);
  const key = `${event} ${place} ${moonKm ?? ''}`;
  const known = clocks.get(key);
  if (known) return known;
  const nodes = localNodes(circumstancesOf(event, place, moonKm));
  clocks.set(key, nodes);
  return nodes;
}

function along(nodes: readonly ClockNode[], value: number, from: 0 | 1, to: 0 | 1): number {
  const inside = clamp(value, nodes[0][from], nodes[nodes.length - 1][from]);
  const next = Math.max(
    1,
    nodes.findIndex((node) => node[from] >= inside),
  );
  const [before, after] = [nodes[next - 1], nodes[next]];
  const share = (inside - before[from]) / (after[from] - before[from]);
  return lerp(before[to], after[to], share);
}

export function secondsAt(unit: number, run: Run): number {
  return along(nodesOf(run), unit, 0, 1);
}

export function unitAt(ut: number, run: Run): number {
  return along(nodesOf(run), ut, 1, 0);
}

export function isInside(ut: number, run: Run): boolean {
  const nodes = nodesOf(run);
  return ut >= nodes[0][1] && ut <= nodes[nodes.length - 1][1];
}

export function carriedUnit(unit: number, from: Run, to: Run): number {
  if (from.event !== to.event) return MIDDLE_UNIT;
  const ut = secondsAt(unit, from);
  return isInside(ut, to) ? unitAt(ut, to) : EARLY_UNIT;
}

type Bounds = readonly (readonly [id: PhaseId, end: number])[];

const WORLD_BOUNDS: Readonly<Partial<Record<EventId, Bounds>>> = {
  aug2: [
    ['outer', 10],
    ['atlantic', 26],
    ['africa', 54],
    ['arabia', 88],
    ['leave', CYCLE],
  ],
  last: [
    ['outer', 20],
    ['spot', 80],
    ['leave', CYCLE],
  ],
  feb6: [
    ['outer', 14],
    ['ring', 86],
    ['leave', CYCLE],
  ],
};

const MISS_BOUNDS: Bounds = [['miss', CYCLE]];

const PARTIAL_BOUNDS: Bounds = [
  ['bite', MIDDLE_UNIT],
  ['back', CYCLE],
];

function centralBounds(middle: 'dark' | 'ring'): Bounds {
  return [
    ['bite', 18],
    ['thin', 41],
    [middle, 59],
    ['back', CYCLE],
  ];
}

const DARK_BOUNDS = centralBounds('dark');
const RING_BOUNDS = centralBounds('ring');

function boundsOf({ kind, event, place, moonKm }: Run): Bounds {
  if (kind === 'world') return WORLD_BOUNDS[event] ?? MISS_BOUNDS;
  const eclipse = circumstancesOf(event, place, moonKm).kind;
  if (eclipse === 'total') return DARK_BOUNDS;
  return eclipse === 'ring' ? RING_BOUNDS : PARTIAL_BOUNDS;
}

const spans = new Map<Bounds, readonly PhaseSpan[]>();

export function phasesOf(run: Run): readonly PhaseSpan[] {
  const bounds = boundsOf(run);
  const known = spans.get(bounds);
  if (known) return known;
  const fresh = bounds.map(([id, end], index) => ({
    id,
    start: index === 0 ? 0 : bounds[index - 1][1],
    end,
  }));
  spans.set(bounds, fresh);
  return fresh;
}

export function phaseAt(unit: number, run: Run): PhaseId {
  const phases = phasesOf(run);
  return (phases.find(({ end }) => unit < end) ?? phases[phases.length - 1]).id;
}

export const REST_UNITS: Readonly<Record<PresetId, number>> = {
  shadow: 26,
  discs: MIDDLE_UNIT,
  months: MIDDLE_UNIT,
  track: 26,
  ground: MIDDLE_UNIT,
  corona: MIDDLE_UNIT,
};

export const START_UNITS: Readonly<Record<PresetId, number>> = {
  shadow: 26,
  discs: MIDDLE_UNIT,
  months: MIDDLE_UNIT,
  track: 11.6,
  ground: 22,
  corona: 33,
};

export const TRACK_UNITS = {
  aug2: { start: 11.6, rest: 26 },
  last: { start: 21.5, rest: 78 },
} as const;

export const MOMENT_UNITS: Readonly<Record<MomentId, number>> = {
  beads: 37,
  diamond: 39.5,
  crown: MIDDLE_UNIT,
  back: 59.5,
};

const COUNTDOWN_S = 1620;
const COUNTDOWN_POWER = 3;

function darkAtTarifa(): number {
  return circumstancesOf('aug2', 'tarifa').c2 ?? 0;
}

export function countdownSeconds(step: number): number {
  return COUNTDOWN_S * (1 - step / COUNTDOWN_RANGE.max) ** COUNTDOWN_POWER;
}

export function countdownUnit(step: number): number {
  if (step >= COUNTDOWN_RANGE.max) return unitAt(darkAtTarifa() + 3, TARIFA_RUN);
  return unitAt(darkAtTarifa() - countdownSeconds(step), TARIFA_RUN);
}

export function secondsToDark(ut: number): number {
  return darkAtTarifa() - ut;
}

export function countdownStep(ut: number): number {
  const left = clamp(secondsToDark(ut), 0, COUNTDOWN_S);
  const step = COUNTDOWN_RANGE.max * (1 - Math.cbrt(left / COUNTDOWN_S));
  return left === 0 ? COUNTDOWN_RANGE.max : Math.min(COUNTDOWN_RANGE.max - 1, Math.round(step));
}
