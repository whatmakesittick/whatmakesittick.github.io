import type { BufferGeometry } from 'three';
import { PART } from '../../../model/layout';
import type { Profile } from './shapes';
import { SHADE, block, boltRing, eye, grooves, lathe, merged, rod } from './shapes';

export interface DrumSize {
  readonly radius: number;
  readonly length: number;
}

export interface LinearSize {
  readonly radius: number;
  readonly length: number;
  readonly rodRadius: number;
  readonly scale: number;
}

export const DRUM = {
  rotary110: { radius: 0.04, length: 0.04 },
  rotary180: { radius: 0.044, length: 0.046 },
} as const satisfies Record<string, DrumSize>;

export const LINEAR = {
  linear8000: {
    radius: PART.housingDiameter / 2,
    length: PART.housingLength,
    rodRadius: PART.rodDiameter / 2,
    scale: 1,
  },
  linear3900: { radius: 0.021, length: 0.13, rodRadius: 0.005, scale: 0.65 },
} as const satisfies Record<string, LinearSize>;

export const NUT_BORE = 0.0145;
export const SCREW_RADIUS = 0.0075;
export const ROLLER_RADIUS = 0.0035;
export const ROLLER_COUNT = 8;
export const SCREW_HEAD_LENGTH = 0.034;
export const ROLLER_ORBIT = SCREW_RADIUS + ROLLER_RADIUS;

const DRUM_SEGMENTS = 30;
const HOUSING_SEGMENTS = 30;
const FIN_PITCH = 0.005;

export function drumGeometry({ radius: r, length: h }: DrumSize): BufferGeometry {
  const half = h / 2;
  const profile: Profile = [
    [0, -half - 0.004],
    [0.3 * r, -half - 0.004],
    [0.3 * r, -half],
    [r - 0.004, -half],
    [r, -half + 0.004],
    ...grooves(r, 0.0015, -half + 0.012, -half + 0.024, 0.004),
    [r, half - 0.006],
    [r - 0.005, half - 0.002],
    [0.8 * r, half - 0.002],
    [0.76 * r, half + 0.004],
    [0.42 * r, half + 0.004],
    [0.4 * r, half + 0.009],
    [0.2 * r, half + 0.009],
    [0.2 * r, half + 0.004],
    [0, half + 0.004],
  ];
  return merged([
    lathe(profile, DRUM_SEGMENTS),
    ...boltRing(8, 0.6 * r, [0, half + 0.005, 0], 'y', 0.003),
    ...boltRing(12, 0.89 * r, [0, half - 0.001, 0], 'y', 0.0028),
    block([0.012, 0.012, 0.022], [r * 0.55, -half - 0.003, r * 0.55], 0.003, SHADE.bolt),
  ]);
}

function housingProfile({ radius: r, length: l, rodRadius, scale: k }: LinearSize): Profile {
  const wall = 0.0045 * k;
  const hole = rodRadius + 0.0005;
  return [
    [hole + 0.003 * k, -l - 0.01 * k],
    [0.55 * r, -l - 0.008 * k],
    [0.9 * r, -l],
    [r, -l + 0.004 * k],
    [r, -0.078 * k],
    ...grooves(r, 0.0022 * k, -0.075 * k, -0.035 * k, FIN_PITCH * k),
    [r, -0.03 * k],
    [0.86 * r, -0.021 * k],
    [0.45 * r, -0.016 * k],
    [0, -0.016 * k],
    [0, -0.03 * k],
    [r - wall, -0.03 * k],
    [r - wall, -l + 0.006 * k],
    [hole, -l + 0.006 * k],
    [hole, -l - 0.01 * k],
  ];
}

export function housingGeometry(size: LinearSize): BufferGeometry {
  const k = size.scale;
  return merged([
    lathe(housingProfile(size), HOUSING_SEGMENTS),
    eye(0.014 * k, 0.006 * k, 0.018 * k),
    block([0.016 * k, 0.014 * k, 0.02 * k], [0, -0.01 * k, 0], 0.003 * k),
    block([0.012 * k, 0.02 * k, 0.016 * k], [size.radius + 0.004 * k, -0.05 * k, 0], 0.003 * k),
    ...boltRing(6, size.radius * 0.72, [0, -size.length - 0.004 * k, 0], 'y', 0.0024 * k),
  ]);
}

export function rodGeometry(size: LinearSize, length: number): BufferGeometry {
  const k = size.scale;
  const neckTop = 0.024 * k;
  return merged([
    eye(0.013 * k, 0.0055 * k, 0.012 * k),
    rod(0.0085 * k, 0.012 * k, [0, 0.016 * k, 0], 'y', 6),
    rod(size.rodRadius, length - neckTop, [0, (length + neckTop) / 2, 0], 'y', 18),
  ]);
}
