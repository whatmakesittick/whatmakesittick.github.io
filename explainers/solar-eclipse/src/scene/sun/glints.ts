import type { Vector4 } from 'three';
import type { LocalLook } from '../../ids';
import { atAngle } from '../../model';
import type { Bead } from '../../model';

export const MOST_GLINTS = 16;

const PIECE = 0.045;
const SOFTNESS = 0.8;
const CORE = 0.0035;
const DEEPEST_VALLEY = 0.0025;

export interface Glint {
  readonly angle: number;
  readonly light: number;
  readonly soft: number;
}

export function canGlint({ ratio, separation }: LocalLook): boolean {
  return ratio * (1 - DEEPEST_VALLEY) - separation < 1;
}

export function brightestOf(beads: readonly Bead[]): Bead | null {
  return beads.reduce<Bead | null>(
    (best, bead) => (best && best.light >= bead.light ? best : bead),
    null,
  );
}

export function lightOf(beads: readonly Bead[]): number {
  return beads.reduce((sum, { light }) => sum + light, 0);
}

function piecesOf({ angle, width, light }: Bead, most: number): Glint[] {
  const count = Math.min(most, Math.max(1, Math.round(width / PIECE)));
  const step = width / count;
  const shares = Array.from({ length: count }, (_, index) => {
    const place = (2 * index + 1) / count - 1;
    return { place, share: 1 - place * place };
  });
  const all = shares.reduce((sum, { share }) => sum + share, 0);
  return shares.map(({ place, share }) => ({
    angle: angle + (place * width) / 2,
    light: (light * share) / all,
    soft: count > 1 ? step * SOFTNESS : CORE + width * 0.3,
  }));
}

export function glintsOf(beads: readonly Bead[]): readonly Glint[] {
  const brightest = beads.toSorted((a, b) => b.light - a.light).slice(0, MOST_GLINTS / 2);
  return brightest
    .flatMap((bead, index) => piecesOf(bead, index === 0 ? MOST_GLINTS / 2 : 1))
    .slice(0, MOST_GLINTS);
}

export function placeGlints(
  slots: readonly Vector4[],
  glints: readonly Glint[],
  power: number,
): void {
  const all = glints.reduce((sum, { light }) => sum + light, 0);
  slots.forEach((slot, index) => {
    if (index >= glints.length) {
      slot.set(0, 0, 0, 1);
      return;
    }
    const { angle, light, soft } = glints[index];
    const [right, up] = atAngle(angle);
    slot.set(right, up, (power * light) / all, soft * soft);
  });
}
