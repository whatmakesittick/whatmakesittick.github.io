import { Vector3 } from 'three';
import type { BufferGeometry } from 'three';
import { toRadians } from '@core/math';
import { BOARD, PROP_RADIUS_M } from '../../../../model';
import { merge, scaleUv, sweep } from '../geometry';
import type { ProfilePoint, SweepFrame } from '../geometry';

type Station = readonly [radiusShare: number, chordShare: number, thickness: number];

const PITCH_M = 0.254;
const MAX_PITCH = toRadians(40);
const PITCH_AXIS = 0.32;
const SAMPLES = 7;
const UV_ALONG = 10;
const UV_AROUND = 4;
const NACA = [0.2969, -0.126, -0.3516, 0.2843, -0.1036] as const;

const STATIONS: readonly Station[] = [
  [0.06, 0.5, 0.42],
  [0.1, 0.78, 0.22],
  [0.17, 0.98, 0.14],
  [0.25, 1, 0.12],
  [0.36, 0.94, 0.11],
  [0.5, 0.82, 0.1],
  [0.64, 0.69, 0.09],
  [0.77, 0.56, 0.085],
  [0.87, 0.44, 0.085],
  [0.94, 0.32, 0.09],
  [0.98, 0.18, 0.1],
  [1, 0.05, 0.12],
];

function halfThickness(share: number): number {
  const [root, linear, square, cube, quartic] = NACA;
  return (
    5 *
    (root * Math.sqrt(share) +
      linear * share +
      square * share ** 2 +
      cube * share ** 3 +
      quartic * share ** 4)
  );
}

function airfoil(): ProfilePoint[] {
  const shares = Array.from(
    { length: SAMPLES + 1 },
    (_, index) => (1 - Math.cos((Math.PI * index) / SAMPLES)) / 2,
  );
  const upper = shares.map((share): ProfilePoint => [share - PITCH_AXIS, halfThickness(share)]);
  const lower = shares
    .slice(1, -1)
    .reverse()
    .map((share): ProfilePoint => [share - PITCH_AXIS, -halfThickness(share)]);
  return [...upper, ...lower];
}

function stationFrame([radiusShare, chordShare, thickness]: Station, lead: number): SweepFrame {
  const radius = radiusShare * PROP_RADIUS_M;
  const chord = chordShare * BOARD.propChord;
  const pitch = Math.min(Math.atan(PITCH_M / (2 * Math.PI * radius)), MAX_PITCH);
  return {
    origin: new Vector3(radius, 0, 0),
    across: new Vector3(0, -Math.sin(pitch), -lead * Math.cos(pitch)).multiplyScalar(chord),
    up: new Vector3(0, Math.cos(pitch), -lead * Math.sin(pitch)).multiplyScalar(chord * thickness),
  };
}

export function propellerGeometry(lead: number): BufferGeometry {
  const profile = airfoil();
  const frames = STATIONS.map((station) => stationFrame(station, lead));
  const blade = scaleUv(sweep(frames, profile, false), UV_ALONG, UV_AROUND);
  const other = blade.clone().rotateY(Math.PI);
  return merge([blade, other]);
}
