import type { BufferGeometry } from 'three';
import { loft, merged, ring } from './loft';
import type { EdgeAt, Ring } from './loft';

interface Patch {
  readonly centre: number;
  readonly half: number;
  readonly top: number;
  readonly bottom: number;
  readonly round: number;
}

const OUTWARD = -Math.PI / 2;
const WALL = 0.006;
const BEVEL = 0.0025;

const CAP_RINGS = [
  ring(-0.06, 0.053, 0.052),
  ring(-0.002, 0.054, 0.053),
  ring(0.02, 0.053, 0.052),
  ring(0.036, 0.045, 0.044),
  ring(0.048, 0.028, 0.027),
  ring(0.053, 0, 0),
];
const UPPER_ARM_RINGS = [
  ring(-0.215, 0.037, 0.038, -0.002),
  ring(-0.17, 0.041, 0.041, -0.002),
  ring(-0.11, 0.048, 0.047),
  ring(-0.066, 0.053, 0.052),
];
const SEAM_RINGS = [ring(-0.072, 0.048, 0.047), ring(-0.054, 0.048, 0.047)];
const ELBOW_PAD_RINGS = [
  ring(-0.33, 0.042, 0.04, -0.002),
  ring(-0.3, 0.05, 0.047, -0.002),
  ring(-0.255, 0.053, 0.05),
  ring(-0.215, 0.05, 0.048),
  ring(-0.188, 0.044, 0.043),
];
const ELBOW_PAD = { centre: OUTWARD + 0.35, half: 1.25, top: -0.19, bottom: -0.322, round: 0.034 };
const THIGH_RINGS = [
  ring(-0.37, 0.045, 0.05, 0.008, 2.2, -0.002),
  ring(-0.33, 0.05, 0.058, 0.009, 2.3, -0.003),
  ring(-0.26, 0.062, 0.071, 0.012, 2.4, -0.005),
  ring(-0.17, 0.075, 0.084, 0.015, 2.5, -0.007),
  ring(-0.08, 0.082, 0.089, 0.016, 2.5, -0.008),
  ring(-0.01, 0.079, 0.084, 0.012, 2.5, -0.008),
];
const THIGH_TOP = -0.03;
const THIGH_INNER_DROP = 0.15;
const THIGH_FRONT_DROP = 0.05;
const THIGH_BACK_OPEN = 0.55;
const KNEE_CAP_RINGS = [
  ring(-0.44, 0.042, 0.044, 0.012),
  ring(-0.405, 0.049, 0.054, 0.012),
  ring(-0.365, 0.051, 0.058, 0.011),
  ring(-0.335, 0.05, 0.058, 0.01),
];
const KNEE_CAP = { centre: 0, half: 1.15, top: -0.338, bottom: -0.44, round: 0.03 };
const SHIN_RINGS = [
  ring(-0.33, 0.029, 0.026, 0.012, 2.4),
  ring(-0.25, 0.036, 0.033, 0.016, 2.5),
  ring(-0.15, 0.043, 0.04, 0.018, 2.6),
  ring(-0.06, 0.046, 0.043, 0.014, 2.6),
  ring(-0.035, 0.045, 0.042, 0.012, 2.6),
];
const SHIN = { centre: 0, half: 1.85, top: -0.04, bottom: -0.325, round: 0.035 };

function patchLoft(rings: readonly Ring[], patch: Patch, wall: number): BufferGeometry {
  const edge =
    (y: number, sign: number): EdgeAt =>
    (angle) => {
      const u = (angle - patch.centre) / patch.half;
      return y + sign * patch.round * u * u * u * u;
    };
  return loft({
    rings,
    rows: 16,
    columns: 28,
    arc: [patch.centre - patch.half, patch.centre + patch.half],
    wall,
    bevel: BEVEL,
    bottom: edge(patch.bottom, 1),
    top: edge(patch.top, -1),
  });
}

function shell(rings: readonly Ring[], rows: number): BufferGeometry {
  return loft({ rings, rows, columns: 48, wall: WALL, bevel: BEVEL });
}

export function upperArmWhite(): BufferGeometry {
  return merged([shell(CAP_RINGS, 14), shell(UPPER_ARM_RINGS, 18)]);
}

export function upperArmBlack(): BufferGeometry {
  const seam = loft({ rings: SEAM_RINGS, rows: 2, columns: 40 });
  return merged([seam, patchLoft(ELBOW_PAD_RINGS, ELBOW_PAD, 0.014)]);
}

function thighTop(angle: number): number {
  const inward = Math.max(0, Math.sin(angle));
  const front = Math.max(0, Math.cos(angle));
  return THIGH_TOP - THIGH_INNER_DROP * inward ** 1.6 - THIGH_FRONT_DROP * front;
}

export function thighWhite(): BufferGeometry {
  return loft({
    rings: THIGH_RINGS,
    rows: 28,
    columns: 64,
    arc: [-Math.PI + THIGH_BACK_OPEN, Math.PI - THIGH_BACK_OPEN],
    wall: WALL,
    bevel: BEVEL,
    top: thighTop,
    bottom: (angle) => -0.36 + 0.025 * Math.max(0, -Math.cos(angle)),
  });
}

export function thighBlack(): BufferGeometry {
  const panel = loft({
    rings: THIGH_RINGS.map((ring) => ({ ...ring, rx: ring.rx - 0.007 })),
    rows: 12,
    columns: 20,
    arc: [0.9, Math.PI - THIGH_BACK_OPEN],
    wall: 0.004,
    bevel: 0.0015,
    top: () => THIGH_TOP,
    bottom: (angle) => thighTop(angle) - 0.012,
  });
  return merged([patchLoft(KNEE_CAP_RINGS, KNEE_CAP, 0.012), panel]);
}

export function shinWhite(): BufferGeometry {
  return patchLoft(SHIN_RINGS, SHIN, WALL);
}
