import type { PlaybackState } from '@core/explainer';
import type { Inputs, SightId, ViewOptions } from '../ids';
import { CYCLE } from '../model';

export type Wish = Partial<Omit<Inputs, 'view'>> & { readonly view?: Partial<ViewOptions> };

export const NIGHT_RING = { kp: null, turned: false } as const;
export const NIGHT_LIGHT = { energyStep: null, filter: 'all' } as const;
const AT_CHURCHILL = { standKm: null, capture: 'camera' } as const;

export function hasEnded({ playing, phase }: Pick<PlaybackState, 'playing' | 'phase'>): boolean {
  return !playing && phase >= CYCLE;
}

function linesAt(sight: SightId, state: Pick<Inputs, 'sight' | 'view'>): boolean {
  if (sight === state.sight) return state.view.lines;
  if (sight === 'field') return true;
  return state.sight === 'field' ? false : state.view.lines;
}

function sameView(one: ViewOptions, other: ViewOptions): boolean {
  return one.lines === other.lines && one.labels === other.labels;
}

export function changed(state: Pick<Inputs, 'sight' | 'view'>, wish: Wish): Partial<Inputs> {
  const sight = wish.sight ?? state.sight;
  const view = { ...state.view, lines: linesAt(sight, state), ...wish.view };
  return {
    ...(sight === 'orbit' ? {} : NIGHT_RING),
    ...(sight === 'ground' ? {} : AT_CHURCHILL),
    ...wish,
    view: sameView(view, state.view) ? state.view : view,
  };
}

export interface UnitSpan {
  readonly from: number;
  readonly to: number;
  readonly otherwise: number;
}

export const STAND_UNITS: UnitSpan = { from: 50, to: 80, otherwise: 56 };
export const CAPTURE_UNITS: UnitSpan = { from: 40, to: CYCLE, otherwise: 86 };

export function unitWithin(unit: number, { from, to, otherwise }: UnitSpan): number {
  return unit >= from && unit <= to ? unit : otherwise;
}
