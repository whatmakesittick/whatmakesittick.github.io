import { clamp, lerp } from '@core/math';
import type { AssemblyState } from '../../ids';
import { EASE_S } from './constants';

const HASTE = 4;
const CLOSE_KM = 0.5;

export interface Shown {
  readonly standKm: number;
  readonly eye: number;
  readonly lines: number;
}

export function wantedOf({ place, capture, lines }: AssemblyState): Shown {
  return {
    standKm: place.standKm,
    eye: capture.mode === 'eye' ? 1 : 0,
    lines: lines ? 1 : 0,
  };
}

const towards = (now: number, goal: number, step: number) => now + clamp(goal - now, -step, step);

export function eased(now: Shown, goal: Shown, deltaSeconds: number): Shown {
  const share = Math.min(1, (deltaSeconds * HASTE) / EASE_S.stand);
  const close = Math.abs(goal.standKm - now.standKm) < CLOSE_KM;
  return {
    standKm: close ? goal.standKm : lerp(now.standKm, goal.standKm, share),
    eye: towards(now.eye, goal.eye, deltaSeconds / EASE_S.eye),
    lines: towards(now.lines, goal.lines, deltaSeconds / EASE_S.lines),
  };
}

export const sameShown = (one: Shown, other: Shown): boolean =>
  one.standKm === other.standKm && one.eye === other.eye && one.lines === other.lines;
