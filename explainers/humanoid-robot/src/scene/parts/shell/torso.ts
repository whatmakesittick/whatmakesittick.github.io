import { BufferGeometry, Float32BufferAttribute, LatheGeometry, Vector2 } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { finish, loft, ringPoint, withInner } from './loft';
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

const WAIST = { rx: 0.05, rz: 0.05, cz: -0.004, power: 3 } as const;
const PELVIS_COLUMNS = 112;
const HIP_COVER_COLUMNS = 64;

const PELVIS_RINGS: readonly Ring[] = [
  { y: -0.022, rx: 0, rz: 0 },
  { y: -0.023, rx: 0.05, rz: 0.034, power: 3 },
  { y: -0.026, rx: 0.074, rz: 0.05, power: 3 },
  { y: -0.04, rx: 0.08, rz: 0.054, power: 3 },
  { y: -0.046, rx: 0.092, rz: 0.062, power: 3.4 },
  { y: -0.048, rx: 0.106, rz: 0.07, power: 3.8 },
  { y: -0.045, rx: 0.115, rz: 0.075, power: 4.6 },
  { y: -0.038, rx: 0.119, rz: 0.077, power: 5 },
  { y: -0.025, rx: 0.12, rz: 0.078, power: 5.5 },
  { y: 0.055, rx: 0.12, rz: 0.078, power: 5.5 },
  { y: 0.07, rx: 0.118, rz: 0.077, power: 5.2 },
  { y: 0.082, rx: 0.112, rz: 0.075, cz: -0.001, power: 4.8 },
  { y: 0.092, rx: 0.1, rz: 0.07, cz: -0.002, power: 4.4 },
  { y: 0.099, rx: 0.085, rz: 0.065, cz: -0.003, power: 3.6 },
  { y: 0.103, rx: 0.07, rz: 0.06, cz: -0.004, power: 3.2 },
  { ...WAIST, y: 0.105, rx: 0.058, rz: 0.055 },
  { ...WAIST, y: 0.108, rx: 0.052, rz: 0.052 },
  { ...WAIST, y: 0.115 },
  { ...WAIST, y: 0.128 },
  { ...WAIST, y: 0.1295, rx: 0.0475, rz: 0.0475 },
  { ...WAIST, y: 0.1325, rx: 0.0475, rz: 0.0475 },
  { ...WAIST, y: 0.134 },
  { ...WAIST, y: 0.158 },
  { ...WAIST, y: 0.162, rx: 0.048, rz: 0.048 },
  { ...WAIST, y: 0.163, rx: 0.044, rz: 0.044 },
  { ...WAIST, y: 0.155, rx: 0.043, rz: 0.043 },
];

const HIP_COVER = { x: 0.12, z: -0.004, slopeFrom: 0.125, slope: 0.4, rise: 0.09 } as const;
const COVER_SIDE = { rx: 0.048, rz: 0.092, power: 5 } as const;

const HIP_COVER_RINGS: readonly Ring[] = [
  { y: -0.027, rx: 0, rz: 0 },
  { y: -0.028, rx: 0.02, rz: 0.055, power: 3.5 },
  { y: -0.03, rx: 0.03, rz: 0.07, power: 4 },
  { y: -0.043, rx: 0.036, rz: 0.078, power: 4.5 },
  { y: -0.047, rx: 0.042, rz: 0.086, power: 5 },
  { y: -0.044, rx: 0.047, rz: 0.091, power: 5 },
  { ...COVER_SIDE, y: -0.036 },
  { ...COVER_SIDE, y: 0.072 },
  { y: 0.084, rx: 0.046, rz: 0.09, power: 4.8 },
  { y: 0.091, rx: 0.042, rz: 0.086, power: 4.5 },
  { y: 0.095, rx: 0.034, rz: 0.078, power: 4 },
  { y: 0.097, rx: 0.02, rz: 0.064, power: 3.5 },
  { y: 0.0975, rx: 0, rz: 0 },
];

const COVER_BOLT = { radius: 0.0042, height: 0.0028, sides: 10 } as const;
const COVER_BOLTS: readonly (readonly [y: number, z: number])[] = [
  [-0.018, -0.058],
  [-0.018, 0.05],
  [0.038, -0.058],
  [0.038, 0.05],
];

const SHOULDER = { x: 0.141, y: 0.391, z: -0.004, radius: 0.05, width: 0.03, round: 0.008 };
const ARC_STEPS = 6;

function roundedProfile(radius: number, length: number, round: number): Vector2[] {
  const points: Vector2[] = [new Vector2(0, 0), new Vector2(radius, 0)];
  for (let i = 0; i <= ARC_STEPS; i += 1) {
    const a = (Math.PI / 2) * (i / ARC_STEPS);
    points.push(
      new Vector2(radius - round + round * Math.cos(a), length - round + round * Math.sin(a)),
    );
  }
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
  const lathe = new LatheGeometry(roundedProfile(radius, width, round), 48);
  lathe.rotateZ(-side * (Math.PI / 2));
  lathe.translate(side * SHOULDER.x, SHOULDER.y, SHOULDER.z);
  return withInner(finish(lathe));
}

function stack(rings: readonly Ring[], columns: number, bend?: (point: number[]) => void) {
  const positions: number[] = [];
  const indices: number[] = [];
  const point = [0, 0, 0];
  rings.forEach((ring, r) => {
    const at = {
      rx: ring.rx,
      rz: ring.rz,
      cx: ring.cx ?? 0,
      cz: ring.cz ?? 0,
      power: ring.power ?? 2,
    };
    for (let c = 0; c < columns; c += 1) {
      ringPoint(at, (c / columns) * Math.PI * 2 - Math.PI, 0, point);
      point[1] = ring.y;
      bend?.(point);
      positions.push(point[0], point[1], point[2]);
      if (r === 0) continue;
      const next = (c + 1) % columns;
      const [a, b] = [(r - 1) * columns + c, (r - 1) * columns + next];
      const [d, e] = [r * columns + c, r * columns + next];
      indices.push(a, b, d, b, e, d);
    }
  });
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  return withInner(finish(geometry));
}

function hipCover(side: number): BufferGeometry {
  const { x, z, slopeFrom, slope, rise } = HIP_COVER;
  const rings = HIP_COVER_RINGS.map((ring) => ({ ...ring, cx: side * x, cz: z }));
  return stack(rings, HIP_COVER_COLUMNS, (point) => {
    const out = Math.max(0, Math.abs(point[0]) - slopeFrom);
    point[1] -= slope * out * smooth(0, rise, point[1]);
  });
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

function coverBolt(side: number, y: number, z: number): BufferGeometry {
  const { radius, height, sides } = COVER_BOLT;
  const { rx, rz, power } = COVER_SIDE;
  const across = rx * (1 - Math.abs((z - HIP_COVER.z) / rz) ** power) ** (1 / power);
  const head = [
    new Vector2(0, 0),
    new Vector2(radius, 0),
    new Vector2(radius, height * 0.45),
    new Vector2(radius * 0.75, height),
    new Vector2(0, height),
  ];
  const lathe = new LatheGeometry(head, sides);
  lathe.rotateZ(-side * (Math.PI / 2));
  lathe.translate(side * (HIP_COVER.x + across - 0.0005), y, z);
  return withInner(finish(lathe));
}

export function pelvisGeometry(): BufferGeometry {
  const bolts = [-1, 1].flatMap((side) => COVER_BOLTS.map(([y, z]) => coverBolt(side, y, z)));
  return merged([stack(PELVIS_RINGS, PELVIS_COLUMNS), hipCover(-1), hipCover(1), ...bolts]);
}
