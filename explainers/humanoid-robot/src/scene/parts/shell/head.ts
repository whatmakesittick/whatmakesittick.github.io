import { BufferGeometry, Float32BufferAttribute } from 'three';
import { FULL_TURN } from '@core/math';
import { HEAD } from '../../../model/skeleton';
import { cylinder, lathe, merged, superPow } from '../geometry/shapes';
import { finish, loft, ring, ringAt, ringPoint } from './loft';

type Point3 = [number, number, number];

const HELMET_RINGS = [
  ring(HEAD.topAbovePivot - HEAD.height, 0.036, 0.042, 0.006),
  ring(-0.012, 0.057, 0.071, 0.017),
  ring(0.02, 0.071, 0.089, 0.014),
  ring(0.07, HEAD.width / 2, 0.096, 0.006),
  ring(0.115, 0.075, 0.094),
  ring(0.15, 0.066, 0.083, -0.004),
  ring(0.172, 0.048, 0.06, -0.006),
  ring(0.184, 0.026, 0.032, -0.006),
  ring(HEAD.topAbovePivot, 0, 0, -0.006),
];
const FACE_Y = 0.072;
const FACE_HALF_HEIGHT = 0.1;
const FACE_HALF_ANGLE = 1.02;
const FACE_POWER = 2.6;
const VISOR_LIFT = 0.0022;
const VISOR_RINGS = 18;
const STRIP_LIFT = 0.0032;
const STRIP_CENTRE = 0.978;
const STRIP_HALO = 0.16;
const STRIP_FROM = -Math.PI - 0.55;
const STRIP_TO = 0.55;
const STRIP_TAPER = 0.18;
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
const AXLE_Y = 0.07;

export function headPoint(angle: number, y: number, offset: number): Point3 {
  const out = [0, y, 0];
  ringPoint(ringAt(HELMET_RINGS, y), angle, offset, out);
  return [out[0], y, out[2]];
}

function faceAt(rho: number, phi: number): [number, number] {
  const e = 2 / FACE_POWER;
  return [
    FACE_HALF_ANGLE * rho * superPow(Math.cos(phi), e),
    FACE_Y + FACE_HALF_HEIGHT * rho * superPow(Math.sin(phi), e),
  ];
}

export const STRIP_EDGE = 'stripEdge';

function grid(
  columns: number,
  rows: number,
  wrap: boolean,
  at: (u: number, v: number) => Point3,
  edge?: (v: number) => number,
): BufferGeometry {
  const positions: number[] = [];
  const edges: number[] = [];
  const indices: number[] = [];
  const cols = wrap ? columns : columns + 1;
  for (let c = 0; c < cols; c += 1) {
    for (let r = 0; r <= rows; r += 1) {
      positions.push(...at(c / columns, r / rows));
      edges.push(edge?.(r / rows) ?? 0);
    }
  }
  const n = rows + 1;
  for (let c = 0; c < (wrap ? cols : cols - 1); c += 1) {
    const c1 = (c + 1) % cols;
    for (let r = 0; r < rows; r += 1) {
      const a = c * n + r;
      const b = c1 * n + r;
      indices.push(a, a + 1, b, b, a + 1, b + 1);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  if (edge) geometry.setAttribute(STRIP_EDGE, new Float32BufferAttribute(edges, 1));
  geometry.setIndex(indices);
  return finish(geometry);
}

export function helmetGeometry(): BufferGeometry {
  return loft({ rings: HELMET_RINGS, rows: 32, columns: 60, wall: 0.004, bevel: 0.0015 });
}

export function visorGeometry(): BufferGeometry {
  const lip = 1 / (VISOR_RINGS + 1);
  return grid(72, VISOR_RINGS + 1, true, (u, v) => {
    const [angle, y] = faceAt(Math.min(1, v / (1 - lip)), u * FULL_TURN);
    return headPoint(angle, y, v > 1 - lip / 2 ? 0 : VISOR_LIFT);
  });
}

export function stripGeometry(): BufferGeometry {
  return grid(
    120,
    2,
    false,
    (u, v) => {
      const phi = STRIP_FROM + (STRIP_TO - STRIP_FROM) * u;
      const width = STRIP_HALO * Math.min(1, Math.min(u, 1 - u) / STRIP_TAPER);
      const [angle, y] = faceAt(STRIP_CENTRE + width * (2 * v - 1), phi);
      return headPoint(angle, y, STRIP_LIFT);
    },
    (v) => Math.abs(2 * v - 1),
  );
}

export function stripAnchor(): Point3 {
  const [angle, y] = faceAt(STRIP_CENTRE, Math.PI);
  return headPoint(angle, y, STRIP_LIFT);
}

export function neckGeometry(): BufferGeometry {
  return finish(lathe(NECK_PROFILE, 40));
}

export function neckMetalGeometry(): BufferGeometry {
  return merged([
    cylinder('y', 0.038, 0.008, 40),
    cylinder('x', 0.011, 0.078, 24, [0, AXLE_Y, 0]),
    ...[-1, 1].map((side) => cylinder('x', 0.018, 0.008, 24, [side * 0.031, AXLE_Y, 0])),
  ]);
}
