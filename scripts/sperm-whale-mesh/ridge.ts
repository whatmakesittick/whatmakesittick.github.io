import { BufferAttribute, BufferGeometry, DoubleSide, Ray } from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import { at } from './centerline.ts';
import type { Point2 } from './centerline.ts';

const AXES = 3;
const KERNEL_SIGMAS = 3;

export interface RidgeSoftening {
  readonly startShare: number;
  readonly fullShare: number;
  readonly fullEndShare: number;
  readonly endShare: number;
  readonly sectorRad: number;
  readonly sectorFadeRad: number;
  readonly cellM: number;
  readonly angleStepRad: number;
  readonly roundSigmaM: number;
  readonly humpSigmaM: number;
  readonly keepKnuckles: number;
  readonly keepTail: number;
  readonly tailFadeShare: readonly [from: number, to: number];
}

export interface RidgeProfile {
  readonly xs: Float32Array;
  readonly before: Float32Array;
  readonly after: Float32Array;
  readonly largestMoveM: number;
}

interface RadiusGrid {
  readonly xs: Float32Array;
  readonly angles: Float32Array;
  readonly radius: Float32Array;
}

function smoothstep(edge0: number, edge1: number, value: number): number {
  const t = Math.min(1, Math.max(0, (value - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function shareOf(x: number, lengthM: number): number {
  return (lengthM / 2 - x) / lengthM;
}

function spaced(from: number, to: number, step: number): Float32Array {
  const count = Math.floor((to - from) / step) + 1;
  return Float32Array.from({ length: count }, (_, k) => from + k * step);
}

function sampleRadius(
  tree: MeshBVH,
  line: readonly Point2[],
  lengthM: number,
  xs: Float32Array,
  angles: Float32Array,
): Float32Array {
  const radius = new Float32Array(xs.length * angles.length).fill(Number.NaN);
  const ray = new Ray();
  angles.forEach((angle, row) => {
    xs.forEach((x, column) => {
      ray.origin.set(x, at(line, shareOf(x, lengthM)).y, 0);
      ray.direction.set(0, Math.cos(angle), Math.sin(angle));
      const hits = tree.raycast(ray, DoubleSide);
      if (hits.length) radius[row * xs.length + column] = Math.max(...hits.map((h) => h.distance));
    });
  });
  return radius;
}

function blurRow(row: Float32Array, sigmaCells: number): Float32Array {
  const reach = Math.ceil(sigmaCells * KERNEL_SIGMAS);
  return row.map((value, k) => {
    if (Number.isNaN(value)) return value;
    let sum = 0;
    let total = 0;
    for (let offset = -reach; offset <= reach; offset++) {
      const sample = row[k + offset];
      if (sample === undefined || Number.isNaN(sample)) continue;
      const weight = Math.exp(-(offset * offset) / (2 * sigmaCells * sigmaCells));
      sum += sample * weight;
      total += weight;
    }
    return sum / total;
  });
}

function knuckleShare(share: number, settings: RidgeSoftening): number {
  const tail = smoothstep(settings.tailFadeShare[0], settings.tailFadeShare[1], share);
  return settings.keepKnuckles + (settings.keepTail - settings.keepKnuckles) * tail;
}

function softenedRow(
  row: Float32Array,
  shares: Float32Array,
  settings: RidgeSoftening,
): Float32Array {
  const rounded = blurRow(row, settings.roundSigmaM / settings.cellM);
  const hump = blurRow(row, settings.humpSigmaM / settings.cellM);
  return hump.map((base, k) => base + knuckleShare(shares[k], settings) * (rounded[k] - base));
}

function bilinear(grid: RadiusGrid, field: Float32Array, x: number, angle: number): number {
  const { xs, angles } = grid;
  const fx = Math.min(xs.length - 1.001, Math.max(0, (x - xs[0]) / (xs[1] - xs[0])));
  const fa = Math.min(
    angles.length - 1.001,
    Math.max(0, (angle - angles[0]) / (angles[1] - angles[0])),
  );
  const cx = Math.floor(fx);
  const ca = Math.floor(fa);
  const tx = fx - cx;
  const ta = fa - ca;
  const value = (column: number, row: number) => field[row * xs.length + column] || 0;
  const low = value(cx, ca) * (1 - tx) + value(cx + 1, ca) * tx;
  const high = value(cx, ca + 1) * (1 - tx) + value(cx + 1, ca + 1) * tx;
  return low * (1 - ta) + high * ta;
}

function ridgeWeight(share: number, angle: number, settings: RidgeSoftening): number {
  const band =
    smoothstep(settings.startShare, settings.fullShare, share) *
    (1 - smoothstep(settings.fullEndShare, settings.endShare, share));
  const sector =
    1 -
    smoothstep(settings.sectorRad, settings.sectorRad + settings.sectorFadeRad, Math.abs(angle));
  return band * sector;
}

function radiusGrid(
  positions: Float32Array,
  indices: Uint32Array,
  line: readonly Point2[],
  lengthM: number,
  settings: RidgeSoftening,
): RadiusGrid {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(positions, AXES));
  geometry.setIndex(new BufferAttribute(indices.slice(), 1));
  const margin = KERNEL_SIGMAS * settings.humpSigmaM;
  const xs = spaced(
    lengthM / 2 - settings.endShare * lengthM - margin,
    lengthM / 2 - settings.startShare * lengthM + margin,
    settings.cellM,
  );
  const reach = settings.sectorRad + settings.sectorFadeRad + settings.angleStepRad;
  const angles = spaced(-reach, reach, settings.angleStepRad);
  return { xs, angles, radius: sampleRadius(new MeshBVH(geometry), line, lengthM, xs, angles) };
}

export function softenRidge(
  positions: Float32Array,
  indices: Uint32Array,
  line: readonly Point2[],
  lengthM: number,
  settings: RidgeSoftening,
): RidgeProfile {
  const grid = radiusGrid(positions, indices, line, lengthM, settings);
  const columns = grid.xs.length;
  const shares = grid.xs.map((x) => shareOf(x, lengthM));
  const target = new Float32Array(grid.radius.length);
  const change = new Float32Array(grid.radius.length);
  grid.angles.forEach((_, row) => {
    const radius = grid.radius.subarray(row * columns, (row + 1) * columns);
    const softened = softenedRow(radius, shares, settings);
    target.set(softened, row * columns);
    softened.forEach((value, k) => (change[row * columns + k] = value - radius[k]));
  });
  let largestMoveM = 0;
  for (let v = 0; v < positions.length / AXES; v++) {
    const x = positions[v * AXES];
    const share = shareOf(x, lengthM);
    const height = positions[v * AXES + 1] - at(line, share).y;
    const side = positions[v * AXES + 2];
    const angle = Math.atan2(side, height);
    const weight = ridgeWeight(share, angle, settings);
    if (weight <= 0) continue;
    const radius = Math.hypot(side, height);
    const move = weight * bilinear(grid, change, x, angle);
    largestMoveM = Math.max(largestMoveM, Math.abs(move));
    const grow = move / Math.max(radius, settings.cellM);
    positions[v * AXES + 1] += height * grow;
    positions[v * AXES + 2] += side * grow;
  }
  const top = Math.round(-grid.angles[0] / settings.angleStepRad) * columns;
  return {
    xs: grid.xs,
    before: grid.radius.slice(top, top + columns),
    after: target.slice(top, top + columns),
    largestMoveM,
  };
}
