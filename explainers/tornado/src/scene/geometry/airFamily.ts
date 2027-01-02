import { FULL_TURN } from '@core/math';
import type { StormState } from '../parts/skyState';

export const MIX = { inflow: 74, tornado: 14, rear: 30, rain: 34 } as const;

export type Streams = 'warm' | 'cool';
export type FamilyId = keyof typeof MIX;
export type Spot = readonly [x: number, y: number, z: number];

type Wind = (storm: StormState, spot: Spot) => Spot;

export interface Family {
  readonly id: FamilyId;
  readonly kind: Streams;
  readonly count: number;
  readonly secondsPerPoint: number;
  readonly wind: Wind;
  readonly start: (random: () => number, share: number) => Spot;
  readonly roomM: (spot: Spot) => number;
}

export function onArc(
  fromDeg: number,
  toDeg: number,
  awayM: number,
  highM: number,
  share: number,
): Spot {
  const turn = ((fromDeg + (toDeg - fromDeg) * share) * FULL_TURN) / 360;
  return [Math.sin(turn) * awayM, highM, -Math.cos(turn) * awayM];
}
