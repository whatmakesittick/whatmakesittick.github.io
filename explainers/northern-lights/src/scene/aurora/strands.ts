import { Vector3 } from 'three';
import { toRadians } from '@core/math';
import {
  EARTH_KM,
  FLARE,
  FLARE_KM,
  KM_PER_DEGREE,
  PATCH_ARC,
  RAY_LEAN_DEG,
  dipoleOf,
} from '../../model';
import { auroraPlace, dipoleOn } from '../stage';
import { FOOT_KM, TOP_KM } from './constants';
import type { Path } from './path';

export interface Strand {
  readonly arc: number;
  readonly aside: number;
  readonly light: number;
  readonly thickKm: number;
  readonly rays: number;
  readonly fine: boolean;
  readonly energy: number;
  readonly hem: number;
}

type Change = Partial<Strand>;

const core = (arc: number, change: Change = {}): Strand => ({
  arc,
  aside: 0,
  light: 1,
  thickKm: 1.1,
  rays: 1,
  fine: true,
  energy: 1,
  hem: 2.4,
  ...change,
});

const veil = (arc: number, change: Change = {}): Strand => ({
  arc,
  aside: 2,
  light: 0.14,
  thickKm: 13,
  rays: 0.25,
  fine: false,
  energy: 0.62,
  hem: 0.5,
  ...change,
});

const PATCH_ASIDE_KM = [-34, -8, 22, 48] as const;

export const STRANDS: readonly Strand[] = [
  core(0),
  core(0, { aside: 5.5, light: 0.42, energy: 0.8 }),
  veil(0, { aside: 3, light: 0.16 }),
  core(1, { light: 0.6 }),
  veil(1),
  ...[2, 3, 4].flatMap((arc) => [core(arc, { rays: 0.75 }), veil(arc)]),
  ...PATCH_ASIDE_KM.map((aside) =>
    veil(PATCH_ARC, { aside, light: 0.4, thickKm: 16, rays: 0.6, energy: 0.55, hem: 0 }),
  ),
];

export const STRIDE = 8;
const LAST_SHARE = 0.9999;

const ANCHOR = dipoleOf(FLARE);
const ANCHOR_NORTH = toRadians(ANCHOR.latitude);
const ANCHOR_TURN = toRadians(ANCHOR.turnDeg);
const NORTH_PER_KM = toRadians(1 / KM_PER_DEGREE);
const TURN_PER_KM = NORTH_PER_KM / Math.cos(ANCHOR_NORTH);
export const ARC_LEAN = Math.tan(toRadians(RAY_LEAN_DEG));

export const ORIGIN_KM = auroraPlace(0, 0, FOOT_KM).multiplyScalar(EARTH_KM);

const [START, QUARTER, POLE] = (
  [
    [0, 0],
    [0, 90],
    [90, 0],
  ] as const
).map(([latitude, turnDeg]) => dipoleOn({ latitude, turnDeg }));

export interface Track {
  readonly north: Float64Array;
  readonly turn: Float64Array;
}

export function emptyTrack(points: number): Track {
  return { north: new Float64Array(points), turn: new Float64Array(points) };
}

export function trackOf({ east, north }: Path, aside: number, into: Track): void {
  const last = east.length - 1;
  for (let index = 0; index <= last; index += 1) {
    const [before, after] = [Math.max(index - 1, 0), Math.min(index + 1, last)];
    const [dx, dy] = [east[after] - east[before], north[after] - north[before]];
    const shift = aside / (Math.hypot(dx, dy) || 1);
    into.north[index] = ANCHOR_NORTH + (north[index] + dx * shift) * NORTH_PER_KM;
    into.turn[index] = ANCHOR_TURN + (east[index] - dy * shift) * TURN_PER_KM;
  }
}

export function placeKm(
  north: number,
  turn: number,
  lean: number,
  heightKm: number,
  into: Vector3,
): Vector3 {
  const latitude = north - lean * (heightKm - FLARE_KM) * NORTH_PER_KM;
  const across = Math.cos(latitude);
  return into
    .copy(START)
    .multiplyScalar(across * Math.cos(turn))
    .addScaledVector(QUARTER, across * Math.sin(turn))
    .addScaledVector(POLE, Math.sin(latitude))
    .multiplyScalar(EARTH_KM + heightKm)
    .sub(ORIGIN_KM);
}

const foot = new Vector3();
const rise = new Vector3();

export function writeTrack(
  { north, turn }: Track,
  strand: number,
  leanAt: (index: number) => number,
  lightAt: (index: number) => number,
  into: Float32Array,
  start: number,
): number {
  const last = north.length - 1;
  for (let index = 0; index <= last; index += 1) {
    const at = (start + index) * STRIDE;
    const lean = leanAt(index);
    placeKm(north[index], turn[index], lean, FOOT_KM, foot).toArray(into, at);
    placeKm(north[index], turn[index], lean, TOP_KM, rise)
      .sub(foot)
      .multiplyScalar(1 / (TOP_KM - FOOT_KM))
      .toArray(into, at + 4);
    into[at + 3] = strand + (index / last) * LAST_SHARE;
    into[at + 7] = lightAt(index);
  }
  return start + last + 1;
}
