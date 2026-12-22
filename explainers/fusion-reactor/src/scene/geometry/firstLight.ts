import { lerp, smoothstep } from '@core/math';

export interface FirstLight {
  readonly startUp: number;
  readonly bands: number;
  readonly clearness: number;
  readonly haze: number;
  readonly edge: number;
  readonly dim: number;
}

export const FIRST_LIGHT = {
  flash: [0.08, 0.16],
  bands: [0.26, 0.4],
  clearing: [0.55, 0.88],
  steadyHaze: 0.6,
  flashPeak: 1.35,
} as const;

export function firstLightAt(share: number): FirstLight {
  const { flash, bands, clearing, steadyHaze, flashPeak } = FIRST_LIGHT;
  const lit = smoothstep(share, ...flash);
  const banded = smoothstep(share, ...bands);
  const clear = smoothstep(share, ...clearing);
  const settle = smoothstep(share, flash[1], bands[0]);
  return {
    startUp: lit * lerp(flashPeak, 1, settle) * (1 - 0.82 * banded),
    bands: banded,
    clearness: clear,
    haze: steadyHaze * clear,
    edge: 0.3 * banded + 0.7 * clear,
    dim: 0.55 * lit + 0.45 * banded,
  };
}
