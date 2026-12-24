import { Mesh } from 'three';
import type { Material, Object3D } from 'three';
import type { Random } from '@core/random';
import type { ScenePoint } from '../../model/frame';
import type { Bin, Look } from '../geometry/bin';
import { LOOKS } from '../finishes';
import type { PartContext } from './context';

export interface Part {
  readonly group: Object3D;
  readonly fine: readonly Object3D[];
}

export function between(random: Random, low: number, high: number): number {
  return low + (high - low) * random();
}

export function pick<T>(random: Random, items: readonly T[]): T {
  return items[Math.floor(random() * items.length)];
}

export function meshOfBin(
  context: PartContext,
  bin: Bin,
  material: Material,
  name: string,
  parent: Object3D,
): Mesh {
  const mesh = new Mesh(context.tracker.track(bin.build()), material);
  mesh.name = name;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

export function mixPoint(a: ScenePoint, b: ScenePoint, t: number): ScenePoint {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

export function offset([x, y, z]: ScenePoint, [dx, dy, dz]: ScenePoint, scale = 1): ScenePoint {
  return [x + dx * scale, y + dy * scale, z + dz * scale];
}

const RAIL = { lift: 0.09, bar: 0.022, foot: 0.03, spacing: 0.9 } as const;

export function handrail(bin: Bin, from: ScenePoint, to: ScenePoint, normal: ScenePoint): void {
  const a = offset(from, normal, RAIL.lift);
  const b = offset(to, normal, RAIL.lift);
  bin.strut(LOOKS.handrail, a, b, RAIL.bar, { sides: 4 });
  const length = Math.hypot(to[0] - from[0], to[1] - from[1], to[2] - from[2]);
  const feet = Math.max(1, Math.round(length / RAIL.spacing));
  for (let i = 0; i <= feet; i += 1) {
    const t = i / feet;
    bin.strut(LOOKS.handrail, mixPoint(from, to, t), mixPoint(a, b, t), RAIL.foot, { sides: 4 });
  }
}

type Corner = readonly [number, number];

export function sidesOfSquare(
  halfWidth: number,
  halfHeight = halfWidth,
): readonly (readonly [Corner, Corner])[] {
  const corners: readonly Corner[] = [
    [halfWidth, halfHeight],
    [-halfWidth, halfHeight],
    [-halfWidth, -halfHeight],
    [halfWidth, -halfHeight],
  ];
  return corners.map((corner, i) => [corner, corners[(i + 1) % corners.length]]);
}

export function lattice(
  bin: Bin,
  look: Look,
  corners: readonly [ScenePoint, ScenePoint, ScenePoint, ScenePoint],
  bays: number,
  radius: number,
  crossed = false,
): void {
  const [a, b, c, d] = corners;
  bin.strut(look, a, b, radius * 1.5).strut(look, d, c, radius * 1.5);
  for (let i = 0; i <= bays; i += 1) {
    const t = i / bays;
    bin.strut(look, mixPoint(a, b, t), mixPoint(d, c, t), radius);
    if (i === bays) return;
    const next = (i + 1) / bays;
    const even = i % 2 === 0;
    if (crossed || even) bin.strut(look, mixPoint(a, b, t), mixPoint(d, c, next), radius);
    if (crossed || !even) bin.strut(look, mixPoint(d, c, t), mixPoint(a, b, next), radius);
  }
}

export interface Face {
  readonly origin: ScenePoint;
  readonly along: ScenePoint;
  readonly across: ScenePoint;
  readonly out: ScenePoint;
}

export function onFace(face: Face, a: number, b: number, lift: number): ScenePoint {
  return offset(offset(offset(face.origin, face.along, a), face.across, b), face.out, lift);
}

export function faceSize(face: Face, a: number, b: number, thick: number): ScenePoint {
  const size = (axis: 0 | 1 | 2): number =>
    Math.abs(face.along[axis]) * a +
    Math.abs(face.across[axis]) * b +
    Math.abs(face.out[axis]) * thick;
  return [size(0), size(1), size(2)];
}

const CLUTTER_LOOKS: readonly Look[] = [
  LOOKS.aluminium,
  LOOKS.aluminium,
  LOOKS.machined,
  LOOKS.darkMetal,
  LOOKS.black,
  LOOKS.ivory,
  LOOKS.warmWhite,
  LOOKS.tan,
];

export function clutter(
  bin: Bin,
  random: Random,
  face: Face,
  length: number,
  width: number,
  count: number,
): void {
  for (let i = 0; i < count; i += 1) {
    const a = between(random, 0, length);
    const b = between(random, -width / 2, width / 2);
    const long = between(random, 0.12, 0.6);
    const wide = between(random, 0.08, 0.36);
    const thick = between(random, 0.05, 0.24);
    const kind = random();
    const look = pick(random, CLUTTER_LOOKS);
    const shade = between(random, 0.75, 1.05);
    if (kind < 0.62)
      bin.box(look, onFace(face, a, b, thick / 2), faceSize(face, long, wide, thick), { shade });
    else if (kind < 0.8)
      bin.strut(
        look,
        onFace(face, a, b, wide / 2),
        onFace(face, a + long, b, wide / 2),
        wide / 2.4,
        {
          sides: 8,
          capped: true,
          shade,
        },
      );
    else if (kind < 0.92)
      handrail(bin, onFace(face, a, b, 0), onFace(face, a + long * 2.2, b, 0), face.out);
    else
      bin.cable(
        LOOKS.cable,
        [
          onFace(face, a, b, 0),
          onFace(face, a + long, b + wide * 0.4, between(random, 0.08, 0.25)),
          onFace(face, a + long * 2.4, b - wide, 0.03),
        ],
        0.02,
      );
  }
}

const HARNESS = {
  step: 0.62,
  wander: 0.16,
  lift: [0.03, 0.2],
  end: -0.14,
  radius: [0.014, 0.034],
} as const;
const HARNESS_LOOKS: readonly Look[] = [
  LOOKS.warmWhite,
  LOOKS.cable,
  LOOKS.cable,
  LOOKS.tan,
  LOOKS.black,
  LOOKS.aluminium,
];

export function harness(
  bin: Bin,
  random: Random,
  face: Face,
  length: number,
  width: number,
  count: number,
): void {
  for (let i = 0; i < count; i += 1) {
    const run = Math.min(length, between(random, 1.6, 5));
    const start = between(random, 0, length - run);
    const steps = Math.max(3, Math.round(run / HARNESS.step));
    let across = between(random, -width / 2, width / 2);
    const path: ScenePoint[] = [];
    for (let k = 0; k <= steps; k += 1) {
      const tied = k % 3 === 0;
      const ending = k === 0 || k === steps;
      path.push(
        onFace(
          face,
          start + (run * k) / steps,
          across,
          ending ? HARNESS.end : tied ? HARNESS.lift[0] : between(random, ...HARNESS.lift),
        ),
      );
      const drift = between(random, -1, 1) * HARNESS.wander * (random() < 0.2 ? 3 : 1);
      across = Math.max(-width / 2, Math.min(width / 2, across + drift));
    }
    bin.cable(pick(random, HARNESS_LOOKS), path, between(random, ...HARNESS.radius));
  }
}
