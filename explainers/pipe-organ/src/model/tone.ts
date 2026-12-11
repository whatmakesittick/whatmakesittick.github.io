import type { FamilyId, StopId } from '../ids';

export const HARMONICS_DB: Readonly<Record<FamilyId, readonly number[]>> = {
  principal: [0, -18, -31, -29, -30, -30, -35, -53, -60, -54, -56],
  flute: [0, -36, -17, -41, -35, -52],
  reed: [-5, -7, 0, -12, -13, -16, -24, -41, -40, -47, -54, -54],
};

export const STOP_GAIN: Readonly<Record<StopId, number>> = {
  principal8: 1,
  octave4: 0.7,
  fifteenth2: 0.5,
  mixture: 0.3,
  gedackt8: 0.8,
  trumpet8: 0.9,
};

const DECIBELS_PER_DECADE = 20;

export function dbToAmplitude(db: number): number {
  return 10 ** (db / DECIBELS_PER_DECADE);
}

export function amplitudes(family: FamilyId): readonly number[] {
  return HARMONICS_DB[family].map(dbToAmplitude);
}
