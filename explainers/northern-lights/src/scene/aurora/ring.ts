import { FULL_TURN, lerp, toRadians } from '@core/math';
import type { AssemblyState } from '../../ids';
import { dipoleOf, placeAt, ringPlace } from '../../model';
import type { RayStrip } from './rays';
import type { Track } from './strands';

export interface RingStrand {
  readonly share: number;
  readonly light: number;
  readonly thickKm: number;
  readonly wave: number;
}

export const RING_STRANDS: readonly RingStrand[] = [
  { share: 0.16, light: 1, thickKm: 26, wave: 0.05 },
  { share: 0.42, light: 0.85, thickKm: 30, wave: 0.08 },
  { share: 0.68, light: 0.7, thickKm: 26, wave: 0.07 },
  { share: 0.88, light: 0.5, thickKm: 24, wave: 0.05 },
];

export const RING_KEV = 5;
const RING_LIGHT = { storm: 1.6, night: 0.3 } as const;
const DAY_LIGHT = 0.3;
const WAVES = [
  { count: 5, share: 0.5 },
  { count: 13, share: 0.33 },
  { count: 31, share: 0.17 },
] as const;
const CLUMPS = 0.55;
const BRIGHTEST_AT = -0.35;

type Ring = AssemblyState['ring'];

export const ringLight = ({ night, strength }: Ring): number =>
  strength * (night ? RING_LIGHT.night : RING_LIGHT.storm);

const hourOf = (share: number) => (share - 0.5) * FULL_TURN;

export function waveAt(hour: number, seed: number): number {
  return WAVES.reduce(
    (sum, { count, share }) => sum + share * Math.sin(hour * count + seed * count),
    0,
  );
}

export function layRing(ring: Ring, strand: number, into: Track): void {
  const { share, wave } = RING_STRANDS[strand];
  const last = into.north.length - 1;
  let before = 0;
  for (let index = 0; index <= last; index += 1) {
    const hour = hourOf(index / last);
    const folded = share + wave * waveAt(hour, strand + 1);
    const { latitude, turnDeg } = dipoleOf(placeAt(ringPlace(ring, folded, hour)));
    const turn = toRadians(turnDeg);
    into.north[index] = toRadians(latitude);
    into.turn[index] = index ? turn + FULL_TURN * Math.round((before - turn) / FULL_TURN) : turn;
    before = into.turn[index];
  }
}

export const nightShare = (hour: number): number =>
  lerp(DAY_LIGHT, 1, Math.cos((hour - BRIGHTEST_AT) / 2) ** 2);

export const leanOfDipole = (north: number): number => 1 / (2 * Math.tan(north));

export function layRingRays({ light, soft, keen, tall }: RayStrip, strand: number): void {
  const last = light.length - 1;
  keen.fill(0);
  tall.fill(1);
  for (let column = 0; column <= last; column += 1) {
    const hour = hourOf(column / last);
    const lit = nightShare(hour) * (1 + CLUMPS * waveAt(hour, strand + 4));
    light[column] = lit;
    soft[column] = lit;
  }
}
