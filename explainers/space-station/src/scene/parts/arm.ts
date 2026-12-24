import type { ScenePoint } from '../../model/frame';
import { toScene } from '../../model/frame';
import { ARM } from '../../model/layout';
import { LOOKS } from '../finishes';
import type { Bin } from '../geometry/bin';
import { lattice, mixPoint, offset } from './fittings';
import type { Kit } from './moduleKit';
import { TONES } from './moduleLooks';

const SHOULDER_LIFT = 0.95;
const UPPER: ScenePoint = [0.36, 0.72, 0.59];
const FORE: ScenePoint = [-0.16, -0.72, 0.675];
const TUBE = ARM.thickness / 2;
const JOINT = { radius: 0.23, length: 0.62 } as const;

export interface ArmPose {
  readonly base: ScenePoint;
  readonly shoulder: ScenePoint;
  readonly elbow: ScenePoint;
  readonly bend: ScenePoint;
  readonly wrist: ScenePoint;
  readonly hand: ScenePoint;
}

function unit([x, y, z]: ScenePoint): ScenePoint {
  const length = Math.hypot(x, y, z);
  return [x / length, y / length, z / length];
}

function joint(bin: Bin, centre: ScenePoint, axis: ScenePoint): void {
  const half = JOINT.length / 2;
  const at = (t: number): ScenePoint => offset(centre, axis, t);
  bin.strut(TONES.armWhite, at(-half), at(half), JOINT.radius, { sides: 16, capped: true });
  bin.strut(TONES.armBand, at(-0.04), at(0.04), JOINT.radius * 1.03, { sides: 16, capped: true });
  bin.strut(LOOKS.machined, at(half), at(half + 0.05), JOINT.radius * 0.7, {
    sides: 12,
    capped: true,
  });
}

const AXES: readonly ScenePoint[] = [
  [0, 1, 0],
  [0, 0, 1],
  [1, 0, 0],
];
const JOINT_STEP = 0.42;

function clusterPoints(start: ScenePoint, towards: ScenePoint): ScenePoint[] {
  const points = [start];
  AXES.forEach((_, i) => {
    points.push(offset(points[i], i === 1 ? towards : AXES[(i + 1) % AXES.length], JOINT_STEP));
  });
  return points;
}

const clusterEnd = (start: ScenePoint, towards: ScenePoint): ScenePoint =>
  clusterPoints(start, towards)[AXES.length];

function cluster(bin: Bin, start: ScenePoint, towards: ScenePoint): void {
  const points = clusterPoints(start, towards);
  AXES.forEach((axis, i) => {
    joint(bin, points[i], axis);
    bin.strut(TONES.armWhite, points[i], points[i + 1], TUBE, { sides: 12 });
  });
}

function boom(bin: Bin, from: ScenePoint, to: ScenePoint): void {
  bin.strut(TONES.armWhite, from, to, TUBE, { sides: 16 });
  for (const t of [0.04, 0.33, 0.66, 0.96])
    bin.strut(
      t === 0.33 ? TONES.armBand : LOOKS.greyPaint,
      mixPoint(from, to, t),
      mixPoint(from, to, t + 0.018),
      TUBE * 1.12,
      { sides: 16, capped: true },
    );
}

function hand(bin: Bin, at: ScenePoint, axis: ScenePoint): void {
  bin.strut(TONES.armWhite, at, offset(at, axis, 0.75), 0.25, { sides: 18, capped: true });
  bin.strut(LOOKS.machined, offset(at, axis, 0.75), offset(at, axis, 0.95), 0.27, {
    sides: 18,
    capped: true,
  });
  bin.strut(TONES.recess, offset(at, axis, 0.94), offset(at, axis, 0.96), 0.2, {
    sides: 18,
    capped: true,
  });
  bin.box(LOOKS.darkMetal, offset(offset(at, axis, 0.45), [0, 1, 0], 0.32), [0.18, 0.16, 0.24]);
}

function carriage({ bins, rich, random }: Kit, base: ScenePoint): void {
  const { metal, cloth, fine } = bins;
  const [deep, across, tall] = ARM.carriage;
  const back = 1.55;
  const front = back + deep * 0.35;
  const z0 = base[2] - across / 2;
  const z1 = base[2] + across / 2;
  const y0 = base[1] - tall / 2;
  const y1 = base[1] + tall / 2;
  for (const x of [back, front])
    lattice(
      metal,
      LOOKS.aluminium,
      [
        [x, y0, z0],
        [x, y0, z1],
        [x, y1, z1],
        [x, y1, z0],
      ],
      rich ? 5 : 3,
      0.055,
      true,
    );
  for (const y of [y0, 0, y1])
    for (const z of [z0, base[2], z1])
      metal.strut(LOOKS.aluminium, [back - 0.25, y, z], [front, y, z], 0.07);
  metal.box(LOOKS.greyPaint, [front, base[1], base[2]], [0.12, 1.7, 1.9]);
  metal.strut(LOOKS.machined, [front, base[1], base[2]], base, 0.36, { sides: 20, capped: true });
  for (const [dy, dz, size] of [
    [1.5, -1.9, 0.9],
    [-1.5, -1.8, 1],
    [1.55, 1.8, 0.8],
    [-1.4, 2, 0.95],
    [1.7, 0, 0.7],
    [-1.75, 0.2, 0.75],
  ])
    cloth.box(
      dz > 0 ? LOOKS.warmWhite : LOOKS.ivory,
      [front + 0.05, base[1] + dy, base[2] + dz],
      [0.6, size, size * 1.1],
      { soft: 0.07, uv: [0.45, 0.45], uvOffset: [random(), random()], shade: 0.8 + random() * 0.2 },
    );
  if (!rich) return;
  for (let i = 0; i < 8; i += 1)
    fine.cable(
      LOOKS.cable,
      [
        [front, base[1] - 1 + i * 0.25, base[2] - 0.8],
        [front + 0.35, base[1] - 0.7 + i * 0.2, base[2] - 0.1],
        [front, base[1] + 0.9 - i * 0.22, base[2] + 0.9],
      ],
      0.022,
    );
}

function dextre({ bins, random }: Kit, foot: ScenePoint): void {
  const { metal, cloth } = bins;
  const body = offset(foot, [1, 0, 0], 0.75);
  metal.strut(TONES.armWhite, foot, body, 0.24, { sides: 14, capped: true });
  cloth.box(LOOKS.warmWhite, offset(body, [0, 1, 0], -0.3), [0.75, 1.7, 0.85], {
    soft: 0.08,
    uv: [0.45, 0.45],
  });
  metal.box(TONES.armBand, offset(body, [1, 0, 0], 0.4), [0.12, 0.7, 0.5]);
  for (const side of [-1, 1]) {
    const points: readonly ScenePoint[] = [
      offset(body, [0, 0.45, side * 0.55]),
      offset(body, [0.35, 0.75, side * 1.15]),
      offset(body, [1.05, -0.35, side * 1.35]),
      offset(body, [0.65, -1.35, side * 0.95]),
      offset(body, [0.95, -1.95, side * 0.75]),
    ];
    points.forEach((point, i) => {
      metal.strut(
        LOOKS.warmWhite,
        offset(point, [0, 0, -0.18]),
        offset(point, [0, 0, 0.18]),
        0.17,
        { sides: 12, capped: true, shade: 0.85 + random() * 0.15 },
      );
      if (i > 0) metal.strut(TONES.armWhite, points[i - 1], point, 0.12, { sides: 10 });
    });
    metal.box(LOOKS.machined, offset(points[4], [0, -0.25, 0]), [0.24, 0.4, 0.2]);
    metal.box(LOOKS.handrail, offset(points[2], [0.2, 0, 0]), [0.05, 0.35, 0.12]);
  }
}

const BASE = toScene(ARM.base);
const ARM_POSE: ArmPose = (() => {
  const shoulder = clusterEnd(offset(BASE, [1, 0, 0], SHOULDER_LIFT), unit(UPPER));
  const elbow = offset(shoulder, unit(UPPER), ARM.boom);
  const bend = offset(elbow, [0.42, 0, 0]);
  const wrist = offset(bend, unit(FORE), ARM.boom);
  return { base: BASE, shoulder, elbow, bend, wrist, hand: clusterEnd(wrist, unit(FORE)) };
})();

export function buildArmCarriage(kit: Kit): void {
  carriage(kit, BASE);
  dextre(kit, [BASE[0] - 0.35, BASE[1] - 0.6, BASE[2] + 2.9]);
}

export function buildArmAtRest({ bins: { metal } }: Kit): void {
  const { base, shoulder, elbow, bend, wrist, hand: end } = ARM_POSE;
  hand(metal, base, [1, 0, 0]);
  cluster(metal, offset(base, [1, 0, 0], SHOULDER_LIFT), unit(UPPER));
  boom(metal, shoulder, elbow);
  joint(metal, elbow, [1, 0, 0]);
  metal.strut(TONES.armWhite, elbow, bend, TUBE, { sides: 12 });
  boom(metal, bend, wrist);
  metal.box(LOOKS.darkMetal, mixPoint(shoulder, elbow, 0.9), [0.3, 0.24, 0.3]);
  cluster(metal, wrist, unit(FORE));
  hand(metal, end, [-0.35, -0.2, 0.91]);
}
