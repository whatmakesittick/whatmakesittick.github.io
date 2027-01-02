import { smoothstep } from '@core/math';
import { seededRandom } from '@core/random';
import type { Triple } from '../constants';

export interface Flash {
  readonly strength: number;
  readonly turn: number;
  readonly up: number;
}

const EVERY_S = 6.4;
const LATEST_START = 0.55;
const SWELL_S = 0.14;
const FADE_S = 0.75;
const ECHO = { afterS: 0.5, strength: 0.45 } as const;
const DARK: Flash = { strength: 0, turn: 0, up: 0 };

function swell(seconds: number): number {
  if (seconds <= 0) return 0;
  return smoothstep(seconds, 0, SWELL_S) * (1 - smoothstep(seconds, SWELL_S, SWELL_S + FADE_S));
}

export function flashAt(seconds: number): Flash {
  const round = Math.floor(seconds / EVERY_S);
  const random = seededRandom(round + 1);
  const since = seconds - (round + random() * LATEST_START) * EVERY_S;
  const strength = Math.max(swell(since), ECHO.strength * swell(since - ECHO.afterS));
  return strength > 0 ? { strength, turn: random() * Math.PI * 2, up: random() } : DARK;
}

const RIDE_FLASHES = [
  { at: 7.75, strength: 0.8, turn: 0.9, up: 0.5 },
  { at: 8.4, strength: 1, turn: 3.6, up: 0.3 },
  { at: 9, strength: 0.7, turn: 5.4, up: 0.6 },
] as const;

export function rideFlashAt(seconds: number): Flash {
  return RIDE_FLASHES.map(({ at, strength, ...place }) => ({
    ...place,
    strength: strength * swell(seconds - at),
  })).reduce((brightest, flash) => (flash.strength > brightest.strength ? flash : brightest));
}

export function flashPlace({ turn, up }: Flash, from: Triple, outM: number, highM: number): Triple {
  return [from[0] + Math.cos(turn) * outM, from[1] + up * highM, from[2] + Math.sin(turn) * outM];
}
