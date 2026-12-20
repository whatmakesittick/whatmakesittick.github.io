import { LatheGeometry, Vector2 } from 'three';
import type { BufferGeometry } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { finish, loft, withInner } from './loft';
import type { Ring } from './loft';

const WALL = 0.006;
const BEVEL = 0.0025;
const AROUND = 128;
const SEAM = 0.0025;

export const CHEST = { lower: 0.108, top: 0.418, frontY: 0.3, frontZ: 0.13 } as const;

const CHEST_RINGS: readonly Ring[] = [
  { y: CHEST.lower, rx: 0.132, rz: 0.114, cz: 0.002, power: 4 },
  { y: 0.15, rx: 0.135, rz: 0.117, cz: 0.003, power: 3.8 },
  { y: 0.2, rx: 0.142, rz: 0.12, cz: 0.006, power: 4 },
  { y: 0.26, rx: 0.149, rz: 0.12, cz: 0.009, power: 4.2 },
  { y: 0.33, rx: 0.153, rz: 0.12, cz: 0.008, power: 4.2 },
  { y: 0.39, rx: 0.153, rz: 0.117, cz: 0.006, power: 4 },
  { y: CHEST.top, rx: 0.151, rz: 0.112, cz: 0.004, power: 3.8 },
  { y: 0.44, rx: 0.147, rz: 0.103, cz: 0.002, power: 3.4 },
  { y: 0.46, rx: 0.13, rz: 0.089, cz: 0, power: 3 },
  { y: 0.476, rx: 0.098, rz: 0.072, cz: -0.004, power: 2.6 },
  { y: 0.488, rx: 0.066, rz: 0.056, cz: -0.006, power: 2.2 },
  { y: 0.497, rx: 0.044, rz: 0.042, cz: -0.006 },
];

const STRAP = { bottom: 0.19, front: 0.75, back: Math.PI - 0.82, blend: 0.1 } as const;

const BELLY_RINGS: readonly Ring[] = [
  { y: 0.05, rx: 0.058, rz: 0.056 },
  { y: 0.054, rx: 0.072, rz: 0.068, power: 2.4 },
  { y: 0.062, rx: 0.1, rz: 0.088, power: 3 },
  { y: 0.074, rx: 0.126, rz: 0.106, cz: 0.004, power: 4 },
  { y: 0.092, rx: 0.136, rz: 0.114, cz: 0.006, power: 6 },
  { y: 0.11, rx: 0.131, rz: 0.112, cz: 0.004, power: 5.5 },
  { y: 0.124, rx: 0.122, rz: 0.106, cz: 0.002, power: 4.5 },
];

const PELVIS_RINGS: readonly Ring[] = [
  { y: -0.04, rx: 0.07, rz: 0.05, power: 3 },
  { y: -0.032, rx: 0.1, rz: 0.074, power: 3.6 },
  { y: -0.015, rx: 0.112, rz: 0.084, power: 4 },
  { y: 0.03, rx: 0.118, rz: 0.088, power: 4.2 },
  { y: 0.07, rx: 0.135, rz: 0.09, power: 4.4 },
  { y: 0.092, rx: 0.166, rz: 0.091, cz: 0.002, power: 4.6 },
  { y: 0.128, rx: 0.168, rz: 0.09, cz: 0.002, power: 4.6 },
  { y: 0.136, rx: 0.155, rz: 0.085, power: 3.8 },
  { y: 0.144, rx: 0.115, rz: 0.075, power: 3 },
  { y: 0.15, rx: 0.07, rz: 0.06, power: 2.4 },
  { y: 0.153, rx: 0.055, rz: 0.052 },
];

const HIP_HOUSING = {
  x: 0.122,
  bottom: -0.036,
  top: 0.082,
  z: -0.004,
  radius: 0.048,
  round: 0.012,
};

const SHOULDER = { x: 0.141, y: 0.391, z: -0.004, radius: 0.05, width: 0.03, round: 0.008 };
const ARC_STEPS = 6;

function roundedProfile(radius: number, length: number, round: number, both: boolean): Vector2[] {
  const points: Vector2[] = [new Vector2(0, 0)];
  const corner = (cy: number, from: number) => {
    for (let i = 0; i <= ARC_STEPS; i += 1) {
      const a = from + (Math.PI / 2) * (i / ARC_STEPS);
      points.push(new Vector2(radius - round + round * Math.cos(a), cy + round * Math.sin(a)));
    }
  };
  if (both) corner(round, -Math.PI / 2);
  else points.push(new Vector2(radius, 0));
  corner(length - round, 0);
  points.push(new Vector2(0, length));
  return points;
}

function smooth(edge0: number, edge1: number, value: number): number {
  const t = Math.min(1, Math.max(0, (value - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function sideness(angle: number): number {
  const u = Math.abs(angle);
  const rise = smooth(STRAP.front, STRAP.front + STRAP.blend, u);
  const fall = smooth(STRAP.back + STRAP.blend, STRAP.back, u);
  return rise * fall;
}

function plateTop(angle: number): number {
  return CHEST.top - (CHEST.top - STRAP.bottom) * sideness(angle);
}

function yokeBottom(angle: number): number {
  return plateTop(angle) + SEAM;
}

function merged(parts: BufferGeometry[]): BufferGeometry {
  const result = mergeGeometries(parts);
  for (const part of parts) part.dispose();
  return result;
}

export function chestWhiteGeometry(): BufferGeometry {
  return loft({
    rings: CHEST_RINGS,
    rows: 28,
    columns: AROUND,
    wall: WALL,
    bevel: BEVEL,
    top: plateTop,
  });
}

function shoulderJoint(side: number): BufferGeometry {
  const { radius, width, round } = SHOULDER;
  const lathe = new LatheGeometry(roundedProfile(radius, width, round, false), 48);
  lathe.rotateZ(-side * (Math.PI / 2));
  lathe.translate(side * SHOULDER.x, SHOULDER.y, SHOULDER.z);
  return withInner(finish(lathe));
}

function hipHousing(side: number): BufferGeometry {
  const { radius, bottom, top, round } = HIP_HOUSING;
  const lathe = new LatheGeometry(roundedProfile(radius, top - bottom, round, true), 40);
  lathe.translate(side * HIP_HOUSING.x, bottom, HIP_HOUSING.z);
  return withInner(finish(lathe));
}

export function chestBlackGeometry(): BufferGeometry {
  const yoke = loft({
    rings: CHEST_RINGS,
    rows: 28,
    columns: AROUND,
    wall: WALL,
    bevel: BEVEL,
    bottom: yokeBottom,
  });
  const belly = loft({ rings: BELLY_RINGS, rows: 14, columns: 96, wall: WALL, bevel: BEVEL });
  return merged([yoke, belly, shoulderJoint(-1), shoulderJoint(1)]);
}

export function pelvisGeometry(): BufferGeometry {
  const cover = loft({ rings: PELVIS_RINGS, rows: 30, columns: 96, wall: 0.005, bevel: 0.002 });
  return merged([cover, hipHousing(-1), hipHousing(1)]);
}
