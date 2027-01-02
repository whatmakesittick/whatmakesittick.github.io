import { Matrix4, Vector2, Vector3 } from 'three';
import type { BufferGeometry } from 'three';
import { FULL_TURN, smoothstep } from '@core/math';
import { HEAD } from '../../../model/layout';
import type { Steps } from '@core/scene/pacing';
import {
  Z_AXIS,
  arc,
  beam,
  block,
  flat,
  hash,
  lathe,
  polar,
  prism,
  smoothRadial,
  tint,
} from './solids';
import type { Rgb } from './solids';

export const ARMS = HEAD.mainArms + HEAD.auxiliaryArms;
export const ARM_STEP = FULL_TURN / ARMS;
export const HEAD_Z = {
  arm: -0.3,
  plate: -0.45,
  back: HEAD.plateZ[1],
  rim: HEAD.rimBackZ,
} as const;
export const RIM = { plate: 6.95, drum: 7.45 } as const;
const OPEN = { large: [2.6, 5.9], small: [6.05, 6.75], margin: 0.15, smallHalf: 0.4 } as const;
const CONE_TIP = 0.4;
const BEVEL = { plate: 0.035, arm: 0.05, fish: 0.025 } as const;
const STEPS = { plate: 96, rim: 96, cone: 32 } as const;
const HOUSING = { size: [0.62, 0.38, 0.16], radius: 0.04, z: -0.025, gaugeZ: -0.12 } as const;

export function armHalf(arm: number): number {
  return arm % 2 === 0 ? 0.5 : 0.3;
}

export function armAngle(arm: number): number {
  return arm * ARM_STEP;
}

export function paint(shade: number) {
  return (p: Vector3, n: Vector3): Rgb => {
    const radius = Math.hypot(p.x, p.y);
    const edge = Math.abs(n.z) > 0.3 && Math.abs(n.z) < 0.95 ? 0.75 : 0;
    const rim = smoothstep(radius, 6.9, RIM.drum) * (n.z > -0.3 ? 0.9 : 0.4);
    const exposure =
      p.z < HEAD_Z.back + 0.05 ? 1 : 0.5 + Math.max(0, HEAD_Z.arm - 0.02 - p.z) * 1.2;
    return [shade, Math.max(edge, rim), Math.min(exposure, 1)];
  };
}

function largeOpening(sector: number): Vector2[] {
  const from = armAngle(sector);
  const to = from + ARM_STEP;
  const left = armHalf(sector) + OPEN.margin;
  const right = armHalf(sector + 1) + OPEN.margin;
  const [inner, outer] = OPEN.large;
  const radii = [0, 1, 2, 3].map((i) => inner + ((outer - inner) * i) / 3);
  return [
    ...radii.map((r) => polar(r, from + left / r)),
    ...arc(outer, from + left / outer, to - right / outer, 5).slice(1, -1),
    ...[...radii].reverse().map((r) => polar(r, to - right / r)),
    ...arc(inner, to - right / inner, from + left / inner, 2).slice(1, -1),
  ];
}

function smallOpening(sector: number): Vector2[] {
  const middle = armAngle(sector) + ARM_STEP / 2;
  const [inner, outer] = OPEN.small;
  return [
    polar(inner, middle - OPEN.smallHalf / inner),
    polar(outer, middle - OPEN.smallHalf / outer),
    polar(outer, middle + OPEN.smallHalf / outer),
    polar(inner, middle + OPEN.smallHalf / inner),
  ];
}

function facePlate(): BufferGeometry {
  const sectors = Array.from({ length: ARMS }, (_, i) => i);
  const holes = [...sectors.map(largeOpening), ...sectors.map(smallOpening)];
  const outline = arc(RIM.plate, 0, FULL_TURN, STEPS.plate);
  return smoothRadial(prism(outline, HEAD_Z.back, HEAD_Z.plate, BEVEL.plate, holes));
}

const ARM_PROFILE = [
  [1.5, HEAD_Z.back],
  [7.3, HEAD_Z.back],
  [RIM.drum, -0.95],
  [RIM.drum, -0.72],
  [6.9, HEAD_Z.arm],
  [1.5, HEAD_Z.arm],
] as const;

function arm(index: number): BufferGeometry {
  const half = armHalf(index);
  const outline = ARM_PROFILE.map(([r, z]) => new Vector2(r, z));
  const angle = armAngle(index);
  const radial = new Vector3(Math.cos(angle), Math.sin(angle), 0);
  const back = new Vector3(Math.sin(angle), -Math.cos(angle), 0);
  return prism(outline, -half, half, BEVEL.arm).applyMatrix4(
    new Matrix4().makeBasis(radial, Z_AXIS, back),
  );
}

function rim(): BufferGeometry {
  return lathe(
    [
      [6.85, HEAD_Z.rim],
      [RIM.drum, HEAD_Z.rim],
      [RIM.drum, -0.75],
      [7.36, -0.55, 1],
      [7.18, -0.42, 1],
      [RIM.plate, -0.35],
      [6.85, -0.35],
      [6.85, HEAD_Z.rim],
    ],
    STEPS.rim,
  );
}

function centre(): BufferGeometry[] {
  const cone = lathe(
    [
      [1.8, HEAD_Z.back],
      [1.8, -0.36],
      [1.5, -0.18, 1],
      [0.9, -0.05, 1],
      [0.3, 0.02],
      [0.001, 0.03],
    ],
    STEPS.cone,
  );
  const tube = lathe(
    [
      [1.85, -4.6],
      [2.4, -4.6],
      [2.4, -4.42],
      [2.05, -4.42],
      [2.05, -1.25],
      [1.85, -1.25],
      [1.85, -4.6],
    ],
    STEPS.cone,
  );
  const fish = [
    [-1, -0.3],
    [1, -0.3],
    [0.85, 0.12],
    [0.42, 0.42],
    [0.12, 0.2],
    [-0.12, 0.2],
    [-0.42, 0.42],
    [-0.85, 0.12],
  ].map(([x, y]) => new Vector2(x, y));
  const blade = prism(fish, -0.07, 0.07, BEVEL.fish).applyMatrix4(
    new Matrix4().makeBasis(new Vector3(1, 0, 0), Z_AXIS, new Vector3(0, -1, 0)),
  );
  const coneTint = (p: Vector3): Rgb => {
    const radius = Math.hypot(p.x, p.y);
    return [1.05, radius < CONE_TIP ? 0.9 : 0, radius > 1.6 ? 0.75 : 0.45];
  };
  return [tint(cone, coneTint), tint(tube, paint(0.8)), tint(blade, () => [0.9, 0.85, 0.5])];
}

function struts(): BufferGeometry[] {
  return Array.from({ length: HEAD.mainArms }, (_, i) => {
    const angle = armAngle(i * 2);
    const from = new Vector3(Math.cos(angle), Math.sin(angle), 0);
    const to = from.clone().multiplyScalar(2.1).setZ(-2.8);
    return tint(beam(from.multiplyScalar(4.8).setZ(-1.25), to, 0.45, 0.45), flat(0.75, 0, 1));
  });
}

function housings(frames: readonly Matrix4[], z: number): BufferGeometry[] {
  return frames.map((frame, i) => {
    const [x, y, depth] = HOUSING.size;
    const box = block(x, y, depth, HOUSING.radius).translate(0, 0, z);
    return tint(box.applyMatrix4(frame), paint(0.8 + 0.2 * hash(i)));
  });
}

export function* headStructure(
  discFrames: readonly Matrix4[],
  gaugeFrames: readonly Matrix4[],
): Steps<BufferGeometry[]> {
  const plate = tint(facePlate(), paint(1));
  yield;
  const arms = Array.from({ length: ARMS }, (_, i) =>
    tint(arm(i), paint(0.9 + 0.15 * hash(i + 3))),
  );
  yield;
  return [
    plate,
    tint(rim(), paint(0.92)),
    ...arms,
    ...centre(),
    ...struts(),
    ...housings(discFrames, HOUSING.z),
    ...housings(gaugeFrames, HOUSING.gaugeZ),
  ];
}
