import { Vector4 } from 'three';
import { toRadians } from '@core/math';
import { SOLAR_TILT } from './constants';

type Patch = readonly [latitude: number, longitude: number, size: number];

const SPOTS: readonly Patch[] = [
  [13, -30, 2.7],
  [11.5, -25.5, 1.2],
  [12.4, -22.5, 0.8],
  [10.6, -21, 1.7],
  [14.4, -24, 0.6],
  [-9, 20, 1.5],
  [-10.4, 24.5, 0.7],
  [-8.6, 27.5, 1.1],
  [-11, 28.6, 0.5],
  [16.5, 46, 1.9],
  [18, 51, 0.8],
];

const SEAS: readonly Patch[] = [
  [33, -16, 20],
  [27, 18, 12],
  [8, 31, 15],
  [17, 59, 7.5],
  [-6, 51, 11.5],
  [-15, 35, 5.5],
  [-20, -17, 11],
  [-24, -39, 6.5],
  [18, -55, 22],
  [0, -45, 14],
  [-10, -23, 7],
  [13, 4, 7],
  [57, -18, 6],
  [57, 8, 6],
  [7, -31, 11],
];

function facing([latitude, longitude, size]: Patch, tilt: number): Vector4 {
  const [height, turn] = [toRadians(latitude), toRadians(longitude)];
  const [x, y, z] = [
    Math.cos(height) * Math.sin(turn),
    Math.sin(height),
    Math.cos(height) * Math.cos(turn),
  ];
  const [sine, cosine] = [Math.sin(tilt), Math.cos(tilt)];
  return new Vector4(x, y * cosine - z * sine, y * sine + z * cosine, toRadians(size));
}

export const SPOT_COUNT = SPOTS.length;
export const SEA_COUNT = SEAS.length;

export function surfaceUniforms() {
  return {
    uSpots: { value: SPOTS.map((spot) => facing(spot, SOLAR_TILT)) },
    uSeas: { value: SEAS.map((sea) => facing(sea, 0)) },
  };
}
