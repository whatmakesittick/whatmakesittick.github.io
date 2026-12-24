import { smoothstep } from '@core/math';
import type { PackingId } from '../ids';
import { climbSpeedAt, heightAt } from './flight';

export interface FinaleShell {
  readonly packing: PackingId;
  readonly x: number;
  readonly z: number;
  readonly fuse: number;
  readonly burstAt: number;
  readonly height: number;
  readonly climb: number;
  readonly turn: number;
  readonly flashes: boolean;
}

export const FINALE = { seconds: 14.2, still: 12 } as const;
export const FLASH_GAP_S = 1.6;

const VIEWER_Z = 720;
const FLASH = { full: 0.12, gone: 0.5 } as const;

type Cue = readonly [packing: PackingId, x: number, z: number, fuse: number, burstAt: number];

const OPENING: readonly Cue[] = [
  ['ring', -75, 120, 5, 1.5],
  ['spiral', 125, 0, 3.8, 3],
  ['double', -150, 40, 5, 4.3],
  ['star', 15, 140, 4.6, 5.4],
  ['ring', 195, -80, 3.6, 6.2],
  ['smiley', -70, 120, 4.4, 6.9],
  ['ball', 85, 0, 4.4, 7.5],
  ['heart', -200, -60, 3.8, 8],
  ['star', -45, 130, 4.8, 8.8],
];

const VOLLEY_AT = 9.9;

const LAST_VOLLEY: readonly Cue[] = [
  ['ring', -105, -250, 3, VOLLEY_AT],
  ['ring', 105, -250, 3, VOLLEY_AT],
  ['ball', -190, -60, 3.5, 10.4],
  ['ball', 190, -60, 3.5, 10.4],
];

const LAST_PLACE = [0, 150, 5.5, 11] as const;

function flashingCues(cues: readonly Cue[]): ReadonlySet<Cue> {
  const flashing = new Set<Cue>();
  let next = Infinity;
  [...cues].reverse().forEach((cue) => {
    const [, , , , burstAt] = cue;
    if (next - burstAt < FLASH_GAP_S) return;
    flashing.add(cue);
    next = burstAt;
  });
  return flashing;
}

function schedule(last: PackingId): readonly FinaleShell[] {
  const cues: readonly Cue[] = [...OPENING, ...LAST_VOLLEY, [last, ...LAST_PLACE]];
  const flashing = flashingCues(cues);
  return cues.map((cue) => {
    const [packing, x, z, fuse, burstAt] = cue;
    return {
      packing,
      x,
      z,
      fuse,
      burstAt,
      height: heightAt(fuse),
      climb: climbSpeedAt(fuse),
      turn: Math.atan2(-x, VIEWER_Z - z),
      flashes: flashing.has(cue),
    };
  });
}

const schedules = new Map<PackingId, readonly FinaleShell[]>();

export function finaleShells(last: PackingId): readonly FinaleShell[] {
  const shells = schedules.get(last) ?? schedule(last);
  schedules.set(last, shells);
  return shells;
}

export function withFewerShells(shells: readonly FinaleShell[]): readonly FinaleShell[] {
  return shells.filter(({ flashes, burstAt }) => flashes || burstAt >= VOLLEY_AT);
}

export function flashStrength({ burstAt, flashes }: FinaleShell, clock: number): number {
  const age = clock - burstAt;
  return flashes && age >= 0 ? 1 - smoothstep(age, FLASH.full, FLASH.gone) : 0;
}

export function finaleFlash(last: PackingId, clock: number): number {
  return Math.max(...finaleShells(last).map((shell) => flashStrength(shell, clock)));
}
