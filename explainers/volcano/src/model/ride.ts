import { clamp, lerp, smoothstep } from '@core/math';
import { frothAtDepth } from './froth';
import { DEPTH_RANGE, depthOf } from './pipe';
import { toUnits } from './scale';

export const RIDE_S = { pipe: 4.2, climb: 3.6, hang: 1.2 } as const;
export const RIDE_TOTAL_S = RIDE_S.pipe + RIDE_S.climb + RIDE_S.hang;

const RUSH = { steady: 34, late: 92 } as const;
const PATH = RUSH.steady + RUSH.late;
const TEAR = { from: 0.7, to: 0.8 } as const;
const OVER = { share: 1.05, more: 1.25 } as const;
const EASES = 1.25;
const ASIDE = { from: 0.36, most: 2.6 } as const;
const PITCH = { up: 87, down: -52, from: 0, to: 0.84 } as const;
const DRIFT = { down: 0.12, aside: 0.35 } as const;

export interface PipeMoment {
  readonly depthM: number;
  readonly travel: number;
  readonly ahead: number;
  readonly share: number;
  readonly torn: number;
}

export interface AirMoment {
  readonly up: number;
  readonly aside: number;
  readonly pitchDeg: number;
}

export function pipeMoment(seconds: number): PipeMoment {
  const along = clamp(seconds / RIDE_S.pipe, 0, 1);
  const depthM = depthOf(lerp(DEPTH_RANGE.min, DEPTH_RANGE.max, along));
  const { share } = frothAtDepth(depthM);
  const travel = RUSH.steady * along + RUSH.late * along ** 3;
  return {
    depthM,
    travel,
    ahead: PATH - travel,
    share,
    torn: smoothstep(share, TEAR.from, TEAR.to),
  };
}

function easedOut(share: number): number {
  return 1 - (1 - share) ** EASES;
}

export function airMoment(seconds: number, fountainM: number): AirMoment {
  const inAir = Math.max(0, seconds - RIDE_S.pipe);
  const climbed = clamp(inAir / RIDE_S.climb, 0, 1);
  const hung = clamp((inAir - RIDE_S.climb) / RIDE_S.hang, 0, 1);
  const top = toUnits(fountainM) * OVER.share + OVER.more;
  const turned = clamp((inAir / RIDE_S.climb - PITCH.from) / (PITCH.to - PITCH.from), 0, 1);
  return {
    up: top * easedOut(climbed) - DRIFT.down * hung * hung,
    aside: ASIDE.most * smoothstep(climbed, ASIDE.from, 1) + DRIFT.aside * hung * hung,
    pitchDeg: lerp(PITCH.up, PITCH.down, smoothstep(turned)),
  };
}
