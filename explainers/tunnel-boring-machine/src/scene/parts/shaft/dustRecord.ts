import { hash } from './geometry';
import type { Xyz } from './geometry';

export const DUST_KIND = { grain: 0, streak: 1, puff: 2 } as const;
export type DustKind = (typeof DUST_KIND)[keyof typeof DUST_KIND];
export const RECORD_FLOATS = 20;
export const DUST_ATTRIBUTES = ['aA', 'aB', 'aC', 'aD', 'aE'] as const;
const VARIANTS = 8;
const TURN = Math.PI * 2;

export interface Motion {
  origin: Xyz;
  velocity: Xyz;
  start: number;
  life: number;
  drag?: number;
  accel?: number;
  period?: number;
  end?: number;
}

export interface Look {
  size: readonly [number, number];
  opacity: number;
  aspect?: number;
  tone?: number;
}

export type Rand = (n: number) => number;

export class DustList {
  readonly values: number[] = [];

  add(kind: DustKind, motion: Motion, look: Look): void {
    const seed = this.count * 7.31 + 0.5;
    const { origin, velocity, start, life, drag = 0, accel = 0, period = 0, end = 0 } = motion;
    const variant = Math.floor(hash(seed) * VARIANTS);
    this.values.push(...origin, start, ...velocity, life, drag, accel, period, end);
    this.values.push(look.size[0], look.size[1], look.opacity, kind * VARIANTS + variant);
    this.values.push(look.aspect ?? 1, hash(seed + 1) * TURN, look.tone ?? 1, seed);
  }

  get count(): number {
    return this.values.length / RECORD_FLOATS;
  }
}

export function spread(count: number, seed: number, make: (k: number, h: Rand) => void): void {
  for (let k = 0; k < count; k++) make(k, (n) => hash(seed + k * 13 + n));
}

export function terminalDrag(speed: number, gravity: number): number {
  return gravity / speed;
}
