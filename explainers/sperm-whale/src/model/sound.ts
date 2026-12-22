import { wrapInto } from '@core/math';
import type { SoundId } from '../ids';
import { inBuzz } from './chases';
import { BUZZ_CLICK_GAP_S, USUAL_CLICK_GAP_S } from './physics';
import { ASCENT_S, PHASE_SECONDS, SURFACE_S } from './timeMap';

export const FIRST_CLICK_AFTER_FLUKE_UP_S = 72;
export const SILENT_BEFORE_SURFACE_S = 360;
export const FIRST_CLICK_S = SURFACE_S + FIRST_CLICK_AFTER_FLUKE_UP_S;
export const LAST_CLICK_S = PHASE_SECONDS.ascend.start + ASCENT_S - SILENT_BEFORE_SURFACE_S;

export const PULSE_LIFE_S = 3.6;
export const PULSE_RANGE_M = 12.6;
export const PULSE_SPEED_MS = PULSE_RANGE_M / PULSE_LIFE_S;
export const BUZZ_PULSE_GAP_S = 0.08;

export function soundAt(seconds: number): SoundId {
  if (seconds < FIRST_CLICK_S || seconds >= LAST_CLICK_S) return 'silent';
  return inBuzz(seconds) ? 'buzz' : 'clicks';
}

export function clickGapAt(sound: SoundId): number | null {
  if (sound === 'silent') return null;
  return sound === 'buzz' ? BUZZ_CLICK_GAP_S : USUAL_CLICK_GAP_S;
}

export function pulseGapS(sound: SoundId): number | null {
  if (sound === 'silent') return null;
  return sound === 'buzz' ? BUZZ_PULSE_GAP_S : USUAL_CLICK_GAP_S;
}

export function pulseAges(sound: SoundId, clockS: number, lifeS = PULSE_LIFE_S): number[] {
  const gap = pulseGapS(sound);
  if (gap === null) return [];
  const count = Math.ceil(lifeS / gap);
  const newest = wrapInto(clockS, gap);
  return Array.from({ length: count }, (_, k) => newest + k * gap).filter((age) => age < lifeS);
}

export function echoAges(sound: SoundId, clockS: number, distanceM: number): number[] {
  const delay = distanceM / PULSE_SPEED_MS;
  return pulseAges(sound, clockS, delay + PULSE_LIFE_S)
    .map((age) => age - delay)
    .filter((age) => age >= 0);
}
