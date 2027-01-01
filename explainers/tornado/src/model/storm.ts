import { lerp, smoothstep } from '@core/math';
import type { StormKindId, StormReading } from '../ids';
import { smoothCurve } from './tables';

export const DAY_BASE_M = 1000;

const FORM = { from: 11, to: 23 } as const;
const KINDS = { between: 15, supercell: 20 } as const;
const LEAN = { upright: 0.02, perMs: 0.008 } as const;
const ORDINARY = { topM: 10_500, anvilM: 9000, rain: 0.8 } as const;
const SUPERCELL_ANVIL_M = 27_000;

const TOP_M = smoothCurve([
  [0, 12_200],
  [22, 12_300],
  [50, 13_000],
  [66, 12_700],
]);

const CLEARING = smoothCurve([
  [57, 0],
  [66, 1],
]);

export function stormKindOf(shearMs: number): StormKindId {
  if (shearMs < KINDS.between) return 'ordinary';
  return shearMs < KINDS.supercell ? 'between' : 'supercell';
}

export function formOf(shearMs: number): number {
  return smoothstep(shearMs, FORM.from, FORM.to);
}

export function leanOf(shearMs: number): number {
  return lerp(LEAN.upright, LEAN.perMs * shearMs, formOf(shearMs));
}

export function stormAt(minutes: number, shearMs: number, baseM = DAY_BASE_M): StormReading {
  const form = formOf(shearMs);
  return {
    form,
    baseM,
    topM: lerp(ORDINARY.topM, TOP_M(minutes), form),
    anvilM: lerp(ORDINARY.anvilM, SUPERCELL_ANVIL_M, form),
    lean: leanOf(shearMs),
    rain: lerp(ORDINARY.rain, 1, form),
    clearing: CLEARING(minutes),
  };
}
