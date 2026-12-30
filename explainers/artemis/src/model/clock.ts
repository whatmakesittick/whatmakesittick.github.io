import { clamp } from '@core/math';
import type { MomentId, PhaseId, PresetId, Run, RunInputs } from '../ids';
import { inverse, line } from './curve';
import type { Curve, Node } from './curve';
import { MOMENTS } from './moments';
import { REAL_PASS, trackOf } from './moonPath';

export const CYCLE = 100;
export const SPEED_RANGE = { min: 0.25, max: 4, step: 0.25, default: 1 } as const;
export const FALL_PACE = 5;

export const FLIGHT: Run = { kind: 'flight', pass: REAL_PASS };
export const KEPT: Run = { kind: 'kept', pass: REAL_PASS };

export function aimedRun(pass: number): Run {
  return { kind: 'aimed', pass };
}

export function runOf({ staging, pass }: RunInputs): Run {
  if (staging === 'keep') return KEPT;
  return pass === REAL_PASS ? FLIGHT : aimedRun(pass);
}

const START_NODES: readonly Node[] = [
  [0, MOMENTS.filling],
  [5.5, MOMENTS.full],
  [8, -60],
  [9, -8],
  [12, MOMENTS.liftoff],
  [15, 6.5],
  [19, 16],
  [28, 122],
  [30, MOMENTS.boosters],
  [33, 135],
  [37, 188],
  [38.5, 198],
  [43, 474],
  [45, MOMENTS.core],
];

const PASSAGE: readonly Node[] = [
  [68.9, -11_300],
  [69.4, -5400],
  [70, -2400],
  [71.4, -1250],
  [72, 0],
  [72.6, 1250],
  [74, 3960],
  [74.8, 11_300],
];

const DAY_NODES: readonly Node[] = [
  [47.5, 520],
  [48.7, MOMENTS.wings],
  [50, MOMENTS.wingsOpen],
  [53, MOMENTS.swing],
  [54.3, MOMENTS.swingEnd],
  [55, 8660],
  [55.6, 10_920],
  [56, 12_180],
  [57, 12_600],
  [57.2, 17_600],
  [58.4, 68_900],
  [58.85, 84_500],
  [59.15, 87_500],
  [59.35, 88_700],
  [59.75, 89_800],
  [60.15, 90_350],
  [61, MOMENTS.push],
  [63, MOMENTS.pushEnd],
  [63.6, 91_800],
  [64.2, 93_100],
  [64.65, 96_000],
  [64.9, 101_500],
  [65, 108_000],
  [65.2, 130_000],
  [66.5, 360_000],
  [68, 396_000],
];

function shifted(nodes: readonly Node[], seconds: number): readonly Node[] {
  return nodes.map(([unit, since]) => [unit, since + seconds]);
}

const HOME_NODES: readonly Node[] = [
  [76.5, 468_000],
  [78, 503_000],
  [78.2, 512_000],
  [79.3, 689_000],
  [79.7, 762_600],
  [80.1, 774_800],
  [80.6, 778_500],
  [81.2, 780_060],
  [82, MOMENTS.module],
  [84, 781_200],
  [86, MOMENTS.air],
  [93, MOMENTS.drogues],
  [95, MOMENTS.mains],
  [99, MOMENTS.splash],
  [CYCLE, MOMENTS.end],
];

const FLIGHT_NODES: readonly Node[] = [
  ...START_NODES,
  ...DAY_NODES,
  ...shifted(PASSAGE, MOMENTS.closest),
  ...HOME_NODES,
];

const KEPT_END = 614;
const KEPT_NODES: readonly Node[] = [...START_NODES, [CYCLE, KEPT_END]];

const AFTER_MOON: readonly Node[] = [
  [76, 34_000],
  [78.5, 72_000],
];
const LAST_LEG: readonly Node[] = [
  [82, -28_800],
  [97, -1100],
  [CYCLE, 0],
];

function aimedNodes(pass: number): readonly Node[] {
  const { closestSeconds, endSeconds } = trackOf(pass);
  const [closest, end] = [Math.round(closestSeconds), Math.floor(endSeconds)];
  return [
    ...START_NODES,
    ...DAY_NODES,
    ...shifted([...PASSAGE, ...AFTER_MOON], closest),
    ...shifted(LAST_LEG, end),
  ];
}

export function nodesOf({ kind, pass }: Run): readonly Node[] {
  if (kind === 'kept') return KEPT_NODES;
  return kind === 'aimed' ? aimedNodes(pass) : FLIGHT_NODES;
}

interface Clock {
  readonly seconds: Curve;
  readonly unit: Curve;
}

const clocks = new Map<string, Clock>();

function clockOf(run: Run): Clock {
  const key = `${run.kind} ${run.kind === 'aimed' ? run.pass : REAL_PASS}`;
  const known = clocks.get(key);
  if (known) return known;
  const nodes = nodesOf(run);
  const clock = { seconds: line(nodes), unit: line(inverse(nodes)) };
  clocks.set(key, clock);
  return clock;
}

export function secondsAt(unit: number, run: Run): number {
  return clockOf(run).seconds(unit);
}

export function unitAt(seconds: number, run: Run): number {
  return clockOf(run).unit(seconds);
}

const FLIGHT_CLOCK = clockOf(FLIGHT);

export function momentUnit(id: MomentId): number {
  return FLIGHT_CLOCK.unit(MOMENTS[id]);
}

export interface PhaseSpan {
  readonly id: PhaseId;
  readonly start: number;
  readonly end: number;
}

const CLIMB_PHASES: readonly PhaseSpan[] = [
  { id: 'fuel', start: 0, end: 12 },
  { id: 'boost', start: 12, end: 30 },
  { id: 'climb', start: 30, end: 45 },
];

const TRIP_PHASES: readonly PhaseSpan[] = [
  ...CLIMB_PHASES,
  { id: 'orbit', start: 45, end: 61 },
  { id: 'moon', start: 61, end: 82 },
];

const PHASES: Readonly<Record<Run['kind'], readonly PhaseSpan[]>> = {
  flight: [...TRIP_PHASES, { id: 'home', start: 82, end: CYCLE }],
  kept: [...CLIMB_PHASES, { id: 'fall', start: 45, end: CYCLE }],
  aimed: [...TRIP_PHASES, { id: 'arrival', start: 82, end: CYCLE }],
};

export function phasesOf({ kind }: Run): readonly PhaseSpan[] {
  return PHASES[kind];
}

export function phaseAt(unit: number, run: Run): PhaseId {
  const spans = phasesOf(run);
  return (spans.find(({ end }) => unit < end) ?? spans[spans.length - 1]).id;
}

export function rateAt(speed: number, unit: number, run: Run): number {
  return phaseAt(unit, run) === 'fall' ? speed * FALL_PACE : speed;
}

export const REST_UNITS: Readonly<Record<PresetId, number>> = {
  cold: 8,
  boosters: 20,
  core: 36,
  keep: 43,
  moon: 71.2,
  home: 88,
};

const FILL_MINUTES = (MOMENTS.full - MOMENTS.filling) / 60;

export const FILL_RANGE = { min: 0, max: FILL_MINUTES, step: 2 } as const;
export const BURN_RANGE = { min: 0, max: 126, step: 1 } as const;
export const DESCENT_RANGE = { min: 0, max: MOMENTS.splash - MOMENTS.air, step: 3 } as const;

export function fillUnit(minutes: number): number {
  return FLIGHT_CLOCK.unit(MOMENTS.filling + clamp(minutes, 0, FILL_MINUTES) * 60);
}

export function burnUnit(seconds: number): number {
  return FLIGHT_CLOCK.unit(clamp(seconds, BURN_RANGE.min, BURN_RANGE.max));
}

export function descentUnit(seconds: number): number {
  return FLIGHT_CLOCK.unit(MOMENTS.air + clamp(seconds, DESCENT_RANGE.min, DESCENT_RANGE.max));
}
