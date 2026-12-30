import type {
  AssemblyState,
  DateId,
  EclipseKind,
  EventId,
  EyesId,
  Inputs,
  LocalLook,
  MonthId,
  PhaseId,
  PlaceId,
  Run,
  TrackId,
  Vec2,
} from '../ids';
import {
  START_UNITS,
  TARIFA_RUN,
  assemblyStateOf,
  axesOf,
  basisAt,
  circumstancesOf,
  inPicture,
  lightLeft,
  lookAt,
  onEarth,
  phaseAt,
  probeAt,
  runOf,
  secondsAt,
  shadowAt,
  siteOf,
  spotAt,
  spotSpeed,
} from '../model';

export type MomentSource = Inputs & { readonly phase: number };

export interface SeenSun {
  readonly kind: EclipseKind;
  readonly offset: Vec2;
  readonly ratio: number;
  readonly covered: number;
  readonly left: number;
  readonly dark: boolean;
  readonly eyes: EyesId;
}

const runs = new Map<string, Run>();

export function liveRun(state: Pick<Inputs, 'sight' | 'event' | 'place' | 'moonKm'>): Run {
  const run = runOf(state);
  const key = `${run.kind} ${run.event} ${run.place} ${run.moonKm ?? ''}`;
  const known = runs.get(key);
  if (known) return known;
  runs.set(key, run);
  return run;
}

export function liveUt(state: MomentSource): number {
  return secondsAt(state.phase, liveRun(state));
}

export function livePhase(state: MomentSource): PhaseId {
  return phaseAt(state.phase, liveRun(state));
}

function remembered<Value>(
  read: (run: Run, ut: number, probeKm: number | null) => Value,
): (state: MomentSource) => Value {
  let last: { run: Run; unit: number; probeKm: number | null; value: Value } | undefined;
  return (state) => {
    const run = liveRun(state);
    const { phase: unit, probeKm } = state;
    if (last?.run !== run || last.unit !== unit || last.probeKm !== probeKm) {
      last = { run, unit, probeKm, value: read(run, secondsAt(unit, run), probeKm) };
    }
    return last.value;
  };
}

function sunAtTheMarker({ event }: Run, ut: number, km: number): SeenSun {
  const { at, offset, ratio, covered, where } = probeAt(event, ut, km);
  const axes = axesOf(shadowAt(event, ut));
  const [east, north] = at ? basisAt(axes, siteOf(onEarth(axes, at))).up : [0, 1];
  const dark = where === 'dark';
  return {
    kind: dark ? 'total' : 'partial',
    offset: inPicture(offset, Math.atan2(east, north)),
    ratio,
    covered,
    left: lightLeft(covered),
    dark,
    eyes: dark ? 'off' : 'on',
  };
}

export const seenSun = remembered<SeenSun>((run, ut, probeKm) =>
  probeKm === null
    ? lookAt(run.event, run.place, ut, run.moonKm)
    : sunAtTheMarker(run, ut, probeKm),
);

function reachesTheGround({ event, place, moonKm }: Run): boolean {
  return moonKm === null || circumstancesOf(event, place, moonKm).kind === 'total';
}

export const liveSpeed = remembered<number | null>((run, ut) =>
  spotAt(run.event, ut)?.dark && reachesTheGround(run) ? spotSpeed(run.event, ut) : null,
);

export function shareCovered(state: MomentSource): number {
  const { dark, covered } = seenSun(state);
  return dark ? 1 : covered;
}

export function tarifaUt(state: MomentSource): number {
  const run = liveRun(state);
  return run.event === TARIFA_RUN.event
    ? secondsAt(state.phase, run)
    : secondsAt(START_UNITS.ground, TARIFA_RUN);
}

export interface SeenDay {
  readonly event: DateId;
  readonly place: PlaceId;
}

export const DATE_PLACES: Readonly<Record<DateId, PlaceId>> = { aug2: 'luxor', feb6: 'atlantic' };

export function discsDay({ sight, event, place }: Inputs): SeenDay {
  const day = event === 'feb6' ? event : 'aug2';
  const inTheMiddle = sight === 'sun' && event === day && circumstancesOf(day, place).seconds > 0;
  return { event: day, place: inTheMiddle ? place : DATE_PLACES[day] };
}

export function deepestLook({ event, place }: SeenDay, moonKm: number | null): LocalLook {
  return lookAt(event, place, circumstancesOf(event, place, moonKm).max, moonKm);
}

export function monthOf(event: EventId): MonthId {
  return event === 'last' ? 'aug2' : event;
}

export function trackDayOf(event: EventId): TrackId {
  return event === 'last' ? event : 'aug2';
}

export function createAssemblyState(state: MomentSource): AssemblyState {
  return assemblyStateOf(state, state.phase);
}
