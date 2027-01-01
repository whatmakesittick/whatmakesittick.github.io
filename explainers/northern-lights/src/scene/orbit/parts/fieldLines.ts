import type { Vector3 } from 'three';
import { FULL_TURN, smoothstep, toDegrees, toRadians } from '@core/math';
import type { AssemblyState } from '../../../ids';
import { FLARE, KM_PER_DEGREE, dipoleOf, ringPlace } from '../../../model';
import type { MagneticPlace } from '../../../model';
import { dipoleOn } from '../../stage';
import type { Stroke } from './strokes';

const COUNT = 10;
const STEPS = 40;
const TALLEST = { far: 1.75, near: 1.2 } as const;
const NEAR_GAP_KM = 72;
const RISES = 0.12;
const ANCHOR = dipoleOf(FLARE);
const KM_PER_TURN = KM_PER_DEGREE * Math.cos(toRadians(ANCHOR.latitude));

function lineFrom({ latitude, turnDeg }: MagneticPlace, tallest: number): Vector3[] {
  const shell = 1 / Math.cos(toRadians(latitude)) ** 2;
  return Array.from({ length: STEPS + 1 }, (_, step) => {
    const radii = 1 + (tallest - 1) * (step / STEPS) ** 1.4;
    const north = toDegrees(Math.acos(Math.sqrt(radii / shell)));
    return dipoleOn({ latitude: north, turnDeg }, radii);
  });
}

export function fieldLines({
  ring,
  view,
  arcs,
}: Pick<AssemblyState, 'ring' | 'view' | 'arcs'>): Stroke[] {
  const isFar = view === 'ring';
  return Array.from({ length: COUNT }, (_, index) => {
    const foot = isFar
      ? ringPlace(ring, 0.5, ((index + 0.5) / COUNT - 0.5) * FULL_TURN)
      : {
          latitude: ANCHOR.latitude + arcs[0].northKm / KM_PER_DEGREE,
          turnDeg: ANCHOR.turnDeg + ((index - (COUNT - 1) / 2) * NEAR_GAP_KM) / KM_PER_TURN,
        };
    return {
      places: lineFrom(foot, isFar ? TALLEST.far : TALLEST.near),
      power: (share) => smoothstep(share, 0, RISES) * (1 - smoothstep(share, 0.35, 1)),
    };
  });
}
