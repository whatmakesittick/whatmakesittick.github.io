import type { BufferGeometry } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { loft } from './loft';
import type { EdgeAt, Ring } from './loft';

const OUTWARD = -Math.PI / 2;
const WALL = 0.006;
const BEVEL = 0.0025;

const CAP_RINGS: readonly Ring[] = [
  { y: -0.06, rx: 0.0495, rz: 0.0475 },
  { y: -0.002, rx: 0.05, rz: 0.048 },
  { y: 0.022, rx: 0.049, rz: 0.047 },
  { y: 0.04, rx: 0.04, rz: 0.038 },
  { y: 0.051, rx: 0.024, rz: 0.023 },
  { y: 0.055, rx: 0, rz: 0 },
];

const UPPER_ARM_RINGS: readonly Ring[] = [
  { y: -0.222, rx: 0.036, rz: 0.038, cz: -0.002 },
  { y: -0.17, rx: 0.04, rz: 0.041, cz: -0.002 },
  { y: -0.1, rx: 0.045, rz: 0.045 },
  { y: -0.066, rx: 0.0495, rz: 0.0475 },
];

const SEAM_RINGS: readonly Ring[] = [
  { y: -0.072, rx: 0.045, rz: 0.043 },
  { y: -0.054, rx: 0.045, rz: 0.043 },
];

const ELBOW_PAD_RINGS: readonly Ring[] = [
  { y: -0.322, rx: 0.04, rz: 0.038, cz: -0.004 },
  { y: -0.28, rx: 0.047, rz: 0.044, cz: -0.004 },
  { y: -0.24, rx: 0.048, rz: 0.045, cz: -0.003 },
  { y: -0.2, rx: 0.044, rz: 0.042, cz: -0.002 },
];
const ELBOW_PAD = { centre: OUTWARD - 0.2, half: 1.05, top: -0.2, bottom: -0.318, round: 0.03 };

const THIGH_RINGS: readonly Ring[] = [
  { y: -0.37, rx: 0.045, rz: 0.05, cx: -0.002, cz: 0.008, power: 2.2 },
  { y: -0.33, rx: 0.05, rz: 0.058, cx: -0.003, cz: 0.009, power: 2.3 },
  { y: -0.26, rx: 0.062, rz: 0.071, cx: -0.005, cz: 0.012, power: 2.4 },
  { y: -0.17, rx: 0.075, rz: 0.084, cx: -0.007, cz: 0.015, power: 2.5 },
  { y: -0.08, rx: 0.082, rz: 0.089, cx: -0.008, cz: 0.016, power: 2.5 },
  { y: -0.01, rx: 0.079, rz: 0.084, cx: -0.008, cz: 0.012, power: 2.5 },
];
const THIGH = { top: -0.03, innerDrop: 0.15, frontDrop: 0.03, bottom: -0.36, backRise: 0.025 };

const KNEE_CAP_RINGS: readonly Ring[] = [
  { y: -0.44, rx: 0.042, rz: 0.044, cz: 0.012 },
  { y: -0.405, rx: 0.049, rz: 0.054, cz: 0.012 },
  { y: -0.365, rx: 0.051, rz: 0.058, cz: 0.011 },
  { y: -0.335, rx: 0.05, rz: 0.058, cz: 0.01 },
];
const KNEE_CAP = { centre: 0, half: 1.15, top: -0.338, bottom: -0.44, round: 0.03 };

const SHIN_RINGS: readonly Ring[] = [
  { y: -0.33, rx: 0.029, rz: 0.026, cz: 0.012, power: 2.4 },
  { y: -0.25, rx: 0.036, rz: 0.033, cz: 0.016, power: 2.5 },
  { y: -0.15, rx: 0.043, rz: 0.04, cz: 0.018, power: 2.6 },
  { y: -0.06, rx: 0.046, rz: 0.043, cz: 0.014, power: 2.6 },
  { y: -0.035, rx: 0.045, rz: 0.042, cz: 0.012, power: 2.6 },
];
const SHIN = { half: 1.85, top: -0.04, bottom: -0.325, round: 0.035 };

interface Patch {
  readonly centre: number;
  readonly half: number;
  readonly top: number;
  readonly bottom: number;
  readonly round: number;
}

function rounded(patch: Patch, sign: 1 | -1): EdgeAt {
  const edge = sign > 0 ? patch.bottom : patch.top;
  return (angle) => {
    const u = (angle - patch.centre) / patch.half;
    return edge + sign * patch.round * u * u * u * u;
  };
}

function patchLoft(rings: readonly Ring[], patch: Patch, wall: number): BufferGeometry {
  return loft({
    rings,
    rows: 16,
    columns: 28,
    arc: [patch.centre - patch.half, patch.centre + patch.half],
    wall,
    bevel: BEVEL,
    bottom: rounded(patch, 1),
    top: rounded(patch, -1),
  });
}

function merged(parts: BufferGeometry[]): BufferGeometry {
  const result = mergeGeometries(parts);
  for (const part of parts) part.dispose();
  return result;
}

export function upperArmWhite(): BufferGeometry {
  const cap = loft({ rings: CAP_RINGS, rows: 14, columns: 48, wall: WALL, bevel: BEVEL });
  const shell = loft({ rings: UPPER_ARM_RINGS, rows: 18, columns: 48, wall: WALL, bevel: BEVEL });
  return merged([cap, shell]);
}

export function upperArmBlack(): BufferGeometry {
  const seam = loft({ rings: SEAM_RINGS, rows: 2, columns: 40 });
  const pad = patchLoft(ELBOW_PAD_RINGS, ELBOW_PAD, 0.014);
  return merged([seam, pad]);
}

function thighTop(angle: number): number {
  const inward = Math.max(0, Math.sin(angle));
  const front = Math.max(0, Math.cos(angle));
  return THIGH.top - THIGH.innerDrop * inward ** 1.6 - THIGH.frontDrop * front;
}

function thighBottom(angle: number): number {
  return THIGH.bottom + THIGH.backRise * Math.max(0, -Math.cos(angle));
}

export function thighWhite(): BufferGeometry {
  return loft({
    rings: THIGH_RINGS,
    rows: 28,
    columns: 64,
    wall: WALL,
    bevel: BEVEL,
    top: thighTop,
    bottom: thighBottom,
  });
}

export function kneeCap(): BufferGeometry {
  return patchLoft(KNEE_CAP_RINGS, KNEE_CAP, 0.012);
}

export function shinWhite(): BufferGeometry {
  return patchLoft(SHIN_RINGS, { centre: 0, ...SHIN }, WALL);
}
