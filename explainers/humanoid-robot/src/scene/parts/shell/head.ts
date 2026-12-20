import {
  BufferGeometry,
  CylinderGeometry,
  Float32BufferAttribute,
  LatheGeometry,
  Vector2,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { HEAD } from '../../../model/skeleton';
import { finish, loft, ringAt, ringPoint } from './loft';
import type { Ring } from './loft';

const CHIN_Y = HEAD.topAbovePivot - HEAD.height;
const HALF_WIDTH = HEAD.width / 2;

export const HELMET_RINGS: readonly Ring[] = [
  { y: CHIN_Y, rx: 0.036, rz: 0.042, cz: 0.006 },
  { y: -0.012, rx: 0.057, rz: 0.071, cz: 0.017 },
  { y: 0.02, rx: 0.071, rz: 0.089, cz: 0.014 },
  { y: 0.07, rx: HALF_WIDTH, rz: 0.096, cz: 0.006 },
  { y: 0.115, rx: 0.075, rz: 0.094, cz: 0 },
  { y: 0.15, rx: 0.066, rz: 0.083, cz: -0.004 },
  { y: 0.172, rx: 0.048, rz: 0.06, cz: -0.006 },
  { y: 0.184, rx: 0.026, rz: 0.032, cz: -0.006 },
  { y: HEAD.topAbovePivot, rx: 0, rz: 0, cz: -0.006 },
];

export const FACE = {
  centreY: 0.072,
  halfHeight: 0.1,
  halfAngle: 1.02,
  power: 2.6,
  lift: 0.0022,
  stripLift: 0.0032,
  stripInner: 0.962,
  stripOuter: 0.994,
  stripFrom: -Math.PI - 0.55,
  stripTo: 0.55,
} as const;

const HELMET = { rows: 32, columns: 60, wall: 0.004, bevel: 0.0015 } as const;
const VISOR = { rings: 18, spokes: 72 } as const;
const STRIP = { steps: 120, taper: 0.18 } as const;

type Point3 = [number, number, number];

export function headPoint(angle: number, y: number, offset: number): Point3 {
  const ring = ringAt(HELMET_RINGS, y, { rx: 0, rz: 0, cx: 0, cz: 0, power: 2 });
  const out = [0, y, 0];
  ringPoint(ring, angle, offset, out);
  return [out[0], y, out[2]];
}

function faceAt(rho: number, phi: number): [number, number] {
  const e = 2 / FACE.power;
  const c = Math.cos(phi);
  const s = Math.sin(phi);
  const angle = FACE.halfAngle * rho * Math.sign(c) * Math.abs(c) ** e;
  const y = FACE.centreY + FACE.halfHeight * rho * Math.sign(s) * Math.abs(s) ** e;
  return [angle, y];
}

function grid(
  columns: number,
  rows: number,
  wrap: boolean,
  at: (u: number, v: number) => Point3,
): BufferGeometry {
  const positions: number[] = [];
  const indices: number[] = [];
  const cols = wrap ? columns : columns + 1;
  for (let c = 0; c < cols; c += 1) {
    for (let r = 0; r <= rows; r += 1) positions.push(...at(c / columns, r / rows));
  }
  const n = rows + 1;
  const spans = wrap ? cols : cols - 1;
  for (let c = 0; c < spans; c += 1) {
    const c1 = (c + 1) % cols;
    for (let r = 0; r < rows; r += 1) {
      const a = c * n + r;
      const b = c1 * n + r;
      indices.push(a, a + 1, b, b, a + 1, b + 1);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  return finish(geometry);
}

export function helmetGeometry(): BufferGeometry {
  return loft({
    rings: HELMET_RINGS,
    rows: HELMET.rows,
    columns: HELMET.columns,
    wall: HELMET.wall,
    bevel: HELMET.bevel,
  });
}

export function visorGeometry(): BufferGeometry {
  const lip = 1 / (VISOR.rings + 1);
  return grid(VISOR.spokes, VISOR.rings + 1, true, (u, v) => {
    const phi = u * Math.PI * 2;
    const rho = Math.min(1, v / (1 - lip));
    const [angle, y] = faceAt(rho, phi);
    return headPoint(angle, y, v > 1 - lip / 2 ? 0 : FACE.lift);
  });
}

export function stripGeometry(): BufferGeometry {
  return grid(STRIP.steps, 1, false, (u, v) => {
    const phi = FACE.stripFrom + (FACE.stripTo - FACE.stripFrom) * u;
    const ends = Math.min(u, 1 - u) / STRIP.taper;
    const width = (FACE.stripOuter - FACE.stripInner) * Math.min(1, ends);
    const rho = FACE.stripOuter - width * (1 - v);
    const [angle, y] = faceAt(rho, phi);
    return headPoint(angle, y, FACE.stripLift);
  });
}

export function stripAnchor(): Point3 {
  const [angle, y] = faceAt(FACE.stripOuter, Math.PI);
  return headPoint(angle, y, FACE.stripLift);
}

const NECK_PROFILE = [
  [0.0, 0.01],
  [0.046, 0.01],
  [0.05, 0.02],
  [0.044, 0.03],
  [0.038, 0.042],
  [0.036, 0.056],
  [0.038, 0.07],
  [0.0, 0.07],
] as const;
const BEARING = { radius: 0.038, height: 0.008, y: 0.0 } as const;
const AXLE = { radius: 0.011, length: 0.078, y: 0.07 } as const;
const CLEVIS = { radius: 0.018, thickness: 0.008, x: 0.031 } as const;

export function neckGeometry(): BufferGeometry {
  const lathe = new LatheGeometry(
    NECK_PROFILE.map(([r, y]) => new Vector2(r, y)),
    40,
  );
  return finish(lathe);
}

export function neckMetalGeometry(): BufferGeometry {
  const bearing = new CylinderGeometry(BEARING.radius, BEARING.radius, BEARING.height, 40);
  bearing.translate(0, BEARING.y, 0);
  const axle = new CylinderGeometry(AXLE.radius, AXLE.radius, AXLE.length, 24);
  axle.rotateZ(Math.PI / 2);
  axle.translate(0, AXLE.y, 0);
  const plates = [-1, 1].map((side) => {
    const plate = new CylinderGeometry(CLEVIS.radius, CLEVIS.radius, CLEVIS.thickness, 24);
    plate.rotateZ(Math.PI / 2);
    plate.translate(side * CLEVIS.x, AXLE.y, 0);
    return plate;
  });
  const parts = [bearing, axle, ...plates].map((g) => g.toNonIndexed());
  const merged = mergeGeometries(parts.map((g) => (g.deleteAttribute('uv'), g)));
  for (const g of [bearing, axle, ...plates, ...parts]) g.dispose();
  return merged;
}
