import type { PlaybackState } from '@core/explainer';
import type { Inputs, PlaceId, Run } from '../ids';
import { CYCLE, EVENTS, carriedUnit, runOf, seesTheSun } from '../model';

export type Wish = Partial<Omit<Inputs, 'view'>> & { view?: Partial<Inputs['view']> };

export const LOOSE = { probeKm: null, pinned: false } as const;

export function hasEnded({ playing, phase }: Pick<PlaybackState, 'playing' | 'phase'>): boolean {
  return !playing && phase >= CYCLE;
}

type Day = Pick<Inputs, 'event' | 'place'>;

const THE_DAY: Day = { event: 'aug2', place: 'tarifa' };
export const FEBRUARY_PLACE: PlaceId = 'atlantic';
export const LAST_PLACE: PlaceId = 'leon';

export function dayAtTheTelescope({ event, place }: Day): Day {
  if (EVENTS[event].result === 'miss') return THE_DAY;
  if (event === 'feb6') return { event, place: FEBRUARY_PLACE };
  if (place === FEBRUARY_PLACE) return { event, place: THE_DAY.place };
  return event === 'last' && !seesTheSun(event, place)
    ? { event, place: LAST_PLACE }
    : { event, place };
}

function placeInSpace({ event, place }: Day): PlaceId {
  if (event === 'feb6') return FEBRUARY_PLACE;
  return place === FEBRUARY_PLACE ? THE_DAY.place : place;
}

function inSpace(inputs: Inputs): Inputs {
  return {
    ...inputs,
    place: placeInSpace(inputs),
    gaze: 'sky',
    moonKm: null,
    view: { ...inputs.view, glasses: false },
  };
}

export function fitted(inputs: Inputs): Inputs {
  if (inputs.sight === 'space') return inSpace(inputs);
  const outside = { ...inputs, ...LOOSE, distance: 'near' } as const;
  if (inputs.sight === 'ground') return { ...outside, ...THE_DAY, moonKm: null };
  return { ...outside, ...dayAtTheTelescope(inputs) };
}

function wished(inputs: Inputs, wish: Wish): Inputs {
  const { sight, event, place, pinned, moonKm, distance, probeKm, gaze, exposure, preset } = {
    ...inputs,
    ...wish,
  };
  const view = { ...inputs.view, ...wish.view };
  return { sight, event, place, pinned, moonKm, distance, probeKm, gaze, exposure, preset, view };
}

function sameRun(one: Run, other: Run): boolean {
  return (
    one.kind === other.kind &&
    one.event === other.event &&
    one.place === other.place &&
    one.moonKm === other.moonKm
  );
}

export function keptUnit(unit: number, from: Run, to: Run): number {
  return sameRun(from, to) ? unit : carriedUnit(unit, from, to);
}

export type Placed = Inputs & { readonly phase: number };

export function changed(state: Placed, wish: Wish, unit?: number): Placed {
  const next = fitted(wished(state, wish));
  return { ...next, phase: unit ?? keptUnit(state.phase, runOf(state), runOf(next)) };
}
