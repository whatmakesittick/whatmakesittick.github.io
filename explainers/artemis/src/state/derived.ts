import { clamp } from '@core/math';
import type {
  AssemblyState,
  CameraView,
  MassReading,
  PhaseId,
  PlaceReading,
  Run,
  RunInputs,
} from '../ids';
import {
  BURN_RANGE,
  DESCENT_RANGE,
  FILL_RANGE,
  MINUTE,
  MOMENTS,
  chutesAt,
  entryAt,
  fireAt,
  mapAt,
  massAt,
  padAt,
  phaseAt,
  piecesAt,
  placeAt,
  poseAt,
  runOf,
  secondsAt,
  skyAt,
  trailAt,
  wingsAt,
} from '../model';
import type { EntryReading } from '../model';
import type { ArtemisState } from './store';

export type MomentSource = RunInputs & Pick<ArtemisState, 'phase'>;
export type ViewSource = MomentSource &
  Pick<ArtemisState, 'preset' | 'view' | 'framing' | 'detail' | 'engine'>;

const runs = new Map<string, Run>();

export function liveRun({ staging, pass }: RunInputs): Run {
  const key = `${staging} ${pass}`;
  const known = runs.get(key);
  if (known) return known;
  const run = runOf({ staging, pass });
  runs.set(key, run);
  return run;
}

export function liveSeconds(state: MomentSource): number {
  return secondsAt(state.phase, liveRun(state));
}

export function livePhase(state: MomentSource): PhaseId {
  return phaseAt(state.phase, liveRun(state));
}

function live<Value>(read: (seconds: number, run: Run) => Value): (state: MomentSource) => Value {
  let last: { readonly unit: number; readonly run: Run; readonly value: Value } | undefined;
  return (state) => {
    const [unit, run] = [state.phase, liveRun(state)];
    if (last?.unit !== unit || last.run !== run) {
      last = { unit, run, value: read(secondsAt(unit, run), run) };
    }
    return last.value;
  };
}

function placeNow(seconds: number, run: Run): PlaceReading {
  const place = placeAt(seconds, run);
  const afloat = run.kind === 'flight' && seconds >= MOMENTS.splash;
  return afloat ? { ...place, speedKmh: 0 } : place;
}

export const livePlace: (state: MomentSource) => PlaceReading = live(placeNow);
export const liveMass: (state: MomentSource) => MassReading = live(massAt);

export function fillMinutes(state: MomentSource): number {
  const minutes = (liveSeconds(state) - MOMENTS.filling) / MINUTE;
  return clamp(minutes, FILL_RANGE.min, FILL_RANGE.max);
}

export function burnSeconds(state: MomentSource): number {
  return clamp(liveSeconds(state), BURN_RANGE.min, BURN_RANGE.max);
}

export function descentSeconds(state: MomentSource): number {
  const { phase } = state;
  if (liveRun(state).kind !== 'flight') return DESCENT_RANGE.min;
  const since = secondsAt(phase, liveRun(state)) - MOMENTS.air;
  return clamp(since, DESCENT_RANGE.min, DESCENT_RANGE.max);
}

export function descentReading(since: number): EntryReading {
  const reading = entryAt(since);
  return since < DESCENT_RANGE.max ? reading : { ...reading, speedKmh: 0 };
}

type ViewUntil = readonly [end: number, view: CameraView];

const PAD_UNTIL: ViewUntil = [15.5, 'pad'];
const CLIMB_UNTIL: ViewUntil = [45.6, 'climb'];
const MOON_ENDS = 76;

const OUTBOUND_VIEWS: readonly ViewUntil[] = [
  PAD_UNTIL,
  CLIMB_UNTIL,
  [56.3, 'upper'],
  [67.6, 'orbit'],
  [MOON_ENDS, 'moon'],
];

const VIEWS: Readonly<Record<Run['kind'], readonly ViewUntil[]>> = {
  flight: [
    ...OUTBOUND_VIEWS,
    [83.4, 'orbit'],
    [93.1, 'capsule'],
    [98.7, 'chutes'],
    [Infinity, 'sea'],
  ],
  kept: [PAD_UNTIL, [Infinity, 'climb']],
  aimed: [...OUTBOUND_VIEWS, [Infinity, 'orbit']],
};

const GHOST_VIEWS: Readonly<Record<Run['kind'], readonly ViewUntil[]>> = {
  flight: [PAD_UNTIL, [45, 'climb'], [93.1, 'whole'], [99, 'chutes'], [Infinity, 'standing']],
  kept: VIEWS.kept,
  aimed: [PAD_UNTIL, [45, 'climb'], [Infinity, 'whole']],
};

const BOOSTER_VIEW = { from: 12, to: 30 } as const;
const CORE_VIEW = { from: 9, to: 45 } as const;

function within(unit: number, { from, to }: Readonly<Record<'from' | 'to', number>>): boolean {
  return unit >= from && unit < to;
}

function viewAt(unit: number, views: readonly ViewUntil[]): CameraView {
  return (views.find(([end]) => unit < end) ?? views[views.length - 1])[1];
}

export function viewOf(state: ViewSource): CameraView {
  const { preset, phase, view, framing, detail, engine } = state;
  if (framing === 'path') return 'path';
  if (detail) return engine === null ? 'fitting' : 'engines';
  if (preset === 'boosters' && within(phase, BOOSTER_VIEW)) return 'booster';
  if (preset === 'core' && within(phase, CORE_VIEW)) return 'core';
  return viewAt(phase, (view.gone ? GHOST_VIEWS : VIEWS)[liveRun(state).kind]);
}

export function createAssemblyState(state: ArtemisState): AssemblyState {
  const { phase: unit, look, seal, engine } = state;
  const run = liveRun(state);
  const seconds = secondsAt(unit, run);
  const view = viewOf(state);
  return {
    view,
    run,
    unit,
    seconds,
    look,
    show: { ...state.view },
    seal,
    engine,
    place: livePlace(state),
    sky: skyAt(seconds, run),
    pose: poseAt(unit, run),
    mass: liveMass(state),
    pieces: piecesAt(unit, run),
    fire: fireAt(unit, run),
    pad: padAt(unit, run),
    chutes: chutesAt(unit, run),
    wings: wingsAt(unit, run),
    trail: trailAt(seconds, run),
    map: view === 'path' ? mapAt(seconds, run) : null,
  };
}
