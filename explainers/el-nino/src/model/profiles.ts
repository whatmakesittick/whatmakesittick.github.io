import { lerp, smoothstep } from '@core/math';
import { clampedCurve } from '@core/rig/curve';
import type { Key } from '@core/rig/curve';
import { EAST_EDGE_E, SAMPLE_LONS, WEST_EDGE_E, sampleAt } from './scale';

export type Profile = Float32Array;

type LonKeys = readonly Key<number>[];

export const GAUGE_E = 250;
export const BOX_WEST_E = 190;
export const BOX_EAST_E = 240;

const BOX_SAMPLES: readonly number[] = SAMPLE_LONS.flatMap((lonE, index) =>
  lonE >= BOX_WEST_E && lonE <= BOX_EAST_E ? [index] : [],
);

function profileFrom(valueAt: (lonE: number) => number): Profile {
  return Float32Array.from(SAMPLE_LONS, valueAt);
}

function profileOf(keys: LonKeys): Profile {
  return profileFrom((lonE) => clampedCurve(keys, lonE));
}

export function meanOf(values: ArrayLike<number>): number {
  return Array.from(values).reduce((sum, value) => sum + value, 0) / values.length;
}

export function boxMean(values: ArrayLike<number>): number {
  return BOX_SAMPLES.reduce((sum, index) => sum + values[index], 0) / BOX_SAMPLES.length;
}

function dividedBy(profile: Profile, divisor: number): Profile {
  return profile.map((value) => value / divisor);
}

function perBoxDegree(profile: Profile): Profile {
  return dividedBy(profile, boxMean(profile));
}

function perGaugeMetre(profile: Profile): Profile {
  return dividedBy(profile, sampleAt(profile, GAUGE_E));
}

export const NORMAL_DEPTH_M = profileOf([
  [WEST_EDGE_E, 154],
  [160, 151],
  [180, 143],
  [200, 122],
  [220, 97],
  [240, 69],
  [250, 58],
  [265, 41],
  [EAST_EDGE_E, 26.5],
]);

export const DEEPENING_SHARE = perGaugeMetre(profileFrom((lonE) => smoothstep(lonE, 165, 268)));

export const SHOALING_SHARE = perGaugeMetre(
  profileOf([
    [WEST_EDGE_E, 0],
    [160, 0.35],
    [180, 0.85],
    [200, 1.25],
    [220, 1.25],
    [240, 1.1],
    [250, 1],
    [265, 0.7],
    [EAST_EDGE_E, 0.45],
  ]),
);

export const WEST_SHARE = profileFrom((lonE) => 1 - smoothstep(lonE, 150, 208));

export const NORMAL_SURFACE_C = profileOf([
  [WEST_EDGE_E, 29.2],
  [160, 29.2],
  [180, 28.7],
  [190, 28.2],
  [215, 27.1],
  [240, 25.9],
  [260, 24.6],
  [275, 23.3],
  [EAST_EDGE_E, 21.2],
]);

export const WARMING_SHARE = perBoxDegree(
  profileOf([
    [WEST_EDGE_E, -0.2],
    [160, 0],
    [180, 0.45],
    [190, 0.7],
    [215, 1],
    [240, 1.3],
    [260, 1.75],
    [275, 2.07],
    [EAST_EDGE_E, 2.4],
  ]),
);

export const COOLING_SHARE = perBoxDegree(
  profileOf([
    [WEST_EDGE_E, -0.1],
    [160, 0],
    [180, 0.6],
    [190, 0.85],
    [215, 1.05],
    [240, 1],
    [260, 0.5],
    [EAST_EDGE_E, 0],
  ]),
);

const WEST_SEASON = 0.35;

export const BOX_SEASON_SHARE = profileFrom(
  (lonE) =>
    lerp(WEST_SEASON, 1, smoothstep(lonE, 165, BOX_WEST_E)) *
    (1 - smoothstep(lonE, BOX_EAST_E, 268)),
);

export const COAST_SEASON_SHARE = profileFrom((lonE) => smoothstep(lonE, BOX_EAST_E, 272.5));

export const TRADE_SHARE = profileOf([
  [WEST_EDGE_E, 0.3],
  [150, 0.5],
  [180, 0.85],
  [220, 1.03],
  [250, 0.8],
  [270, 0.6],
  [EAST_EDGE_E, 0.4],
]);
