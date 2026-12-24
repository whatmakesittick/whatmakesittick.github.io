import { Vector3 } from 'three';
import { clampedCurve } from '@core/rig/curve';
import type { Key } from '@core/rig/curve';
import { FULL_TURN, lerp, smoothstep } from '@core/math';
import { sampleField } from '../../../geometry/repair/folds';
import { curvePath, straightPath } from '../../../geometry/repair/path';
import type { CurveLine } from '../../../geometry/repair/rig';
import { asLine, lineAlong } from '../../../geometry/repair/softLine';
import { pipe } from '../../../geometry/repair/solids';
import { tubeGeometry } from '../../../geometry/repair/tube';
import { GATHER_TILE } from '../looks';
import type { Parts, RepairKit } from '../looks';
import { TONE } from '../tones';
import type { Side } from './figure';

interface Finger {
  readonly x: number;
  readonly scale: number;
  readonly splay: number;
  readonly lag: number;
}

type Rgb = readonly [number, number, number];

const FINGERS: readonly Finger[] = [
  { x: 0.0375, scale: 0.96, splay: 0.05, lag: -0.03 },
  { x: 0.0125, scale: 1.04, splay: 0.012, lag: 0 },
  { x: -0.0125, scale: 1, splay: -0.014, lag: 0.03 },
  { x: -0.0365, scale: 0.86, splay: -0.05, lag: 0.09 },
];
const BONES = [0.042, 0.031, 0.027] as const;
const CURLS = [0.44, 1.32, 1.16] as const;
const KNUCKLE = { y: 0.096, z: 0.003, inside: 0.03 } as const;
const FINGER = { base: 0.0146, tip: 0.0124, rows: 46, cols: 18, cap: 0.012 } as const;
const PLEAT = { pitch: 0.0076, height: 0.0007, crease: 0.0016 } as const;
const PAD: Rgb = [0.17, 0.19, 0.215];
const CLOTH: Rgb = [1, 1, 1];
const THUMB: readonly (readonly [number, number, number])[] = [
  [0.012, 0.012, -0.004],
  [0.034, 0.034, -0.016],
  [0.05, 0.062, -0.037],
  [0.044, 0.089, -0.058],
  [0.028, 0.108, -0.064],
];
const THUMB_OPEN: typeof THUMB = [
  [0.012, 0.012, -0.004],
  [0.036, 0.034, -0.012],
  [0.058, 0.062, -0.026],
  [0.066, 0.09, -0.036],
  [0.064, 0.114, -0.04],
];
const PALM_WIDTH: readonly Key<number>[] = [
  [0, 0.037],
  [0.035, 0.042],
  [0.075, 0.053],
  [0.11, 0.0525],
  [0.128, 0.046],
  [0.136, 0.02],
];
const PALM_DEPTH: readonly Key<number>[] = [
  [0, 0.034],
  [0.04, 0.031],
  [0.08, 0.026],
  [0.115, 0.02],
  [0.128, 0.015],
  [0.136, 0.006],
];
const PALM = { start: -0.03, end: 0.106, rows: 40, cols: 44, exponent: 2.5 } as const;
const BAND = { from: 0.062, to: 0.088, lift: 0.0022 } as const;

export const DIGITS = FINGERS.length + 1;
const THUMB_AT = FINGERS.length;
const THUMB_WIDTH = 1.12;
const FULL_THUMB = 0.126;

const mixTone = (from: Rgb, to: Rgb, share: number): Rgb =>
  [0, 1, 2].map((i) => lerp(from[i], to[i], share)) as unknown as Rgb;

function fingerPoints({ x, scale, splay, lag }: Finger, side: Side, curl: number): Vector3[] {
  let angle = 0;
  const at = new Vector3(side * x, KNUCKLE.y, KNUCKLE.z);
  const points = [
    new Vector3(side * x * 0.92, KNUCKLE.y - KNUCKLE.inside, KNUCKLE.z - 0.004),
    at.clone(),
  ];
  BONES.forEach((bone, i) => {
    angle += CURLS[i] * (curl + lag * (1 - curl));
    const reach = bone * scale;
    const forward = Math.cos(angle) * reach;
    at.add(new Vector3(side * splay * forward, forward, -Math.sin(angle) * reach));
    points.push(at.clone());
  });
  return points;
}

function thumbPoints(side: Side, curl: number): Vector3[] {
  return THUMB.map((grip, i) =>
    new Vector3(...THUMB_OPEN[i])
      .lerp(new Vector3(...grip), curl)
      .multiply(new Vector3(side, 1, 1)),
  );
}

export function digitLine(index: number, side: Side, curl: number): CurveLine {
  const points =
    index === THUMB_AT ? thumbPoints(side, curl) : fingerPoints(FINGERS[index], side, curl);
  return lineAlong(points, new Vector3(1, 0, 0));
}

function digit(
  kit: RepairKit,
  length: number,
  radius: number,
  seed: number,
): ReturnType<typeof tubeGeometry> {
  const { cap, tip } = FINGER;
  const straight = tubeGeometry({
    path: straightPath(length),
    rows: Math.round(FINGER.rows * kit.detail),
    cols: Math.max(10, Math.round(FINGER.cols * kit.detail)),
    tile: GATHER_TILE / 6,
    radius: (distance) => {
      const body = lerp(radius, tip * (radius / FINGER.base), distance / length);
      const over = Math.max(0, distance - (length - cap)) / cap;
      return body * Math.sqrt(Math.max(1 - over * over, 1e-4));
    },
    height: (distance, angle) => {
      const free = 1 - smoothstep(distance, length - 0.03, length - 0.018);
      const wave = Math.abs(
        Math.sin((distance / PLEAT.pitch) * Math.PI + Math.sin(angle * 2 + seed) * 0.5),
      );
      const cloth = sampleField(
        kit.gathers,
        angle / FULL_TURN + seed * 0.13,
        distance * 7 + seed * 0.29,
      );
      const edge =
        smoothstep(distance, length - 0.031, length - 0.028) *
        (1 - smoothstep(distance, length - 0.02, length - 0.012));
      return free * (PLEAT.height * wave + PLEAT.crease * cloth * 420 * 0.35) - edge * 0.0006;
    },
    shade: (distance, angle) => {
      const tipShare = smoothstep(distance, length - 0.0285, length - 0.027);
      const under = smoothstep(Math.cos(angle), 0.62, 0.72) * smoothstep(distance, 0.04, 0.043);
      return mixTone(CLOTH, PAD, Math.max(tipShare, under));
    },
  });
  return asLine(straight, length);
}

function palmRadius(distance: number, angle: number): number {
  const wide = clampedCurve(PALM_WIDTH, distance);
  const deep = clampedCurve(PALM_DEPTH, distance);
  const { exponent } = PALM;
  return (
    (Math.abs(Math.cos(angle) / deep) ** exponent + Math.abs(Math.sin(angle) / wide) ** exponent) **
    (-1 / exponent)
  );
}

export function addGlove(
  kit: RepairKit,
  parts: Parts,
  side: Side,
  hand: number,
  digitAt: (index: number) => number,
): void {
  parts.on(hand);
  const path = curvePath(
    [
      new Vector3(0, PALM.start, 0),
      new Vector3(0, 0.03, 0.001),
      new Vector3(0, 0.07, 0.001),
      new Vector3(0, PALM.end, -0.003),
    ],
    new Vector3(0, 0, 1),
  );
  const palm = tubeGeometry({
    path,
    rows: Math.round(PALM.rows * kit.detail),
    cols: Math.round(PALM.cols * kit.detail),
    tile: GATHER_TILE / 3,
    radius: palmRadius,
    height: (distance, angle) => {
      const band =
        smoothstep(distance, BAND.from, BAND.from + 0.003) *
        (1 - smoothstep(distance, BAND.to, BAND.to + 0.003));
      return (
        BAND.lift * band +
        0.9 * sampleField(kit.gathers, angle / FULL_TURN, distance * 4 + side * 0.2)
      );
    },
    shade: (distance, angle) =>
      mixTone(
        CLOTH,
        PAD,
        smoothstep(-Math.cos(angle), 0.55, 0.62) * smoothstep(distance, 0.03, 0.034),
      ),
  });
  parts.add('cloth', palm, TONE.suit);
  FINGERS.forEach(({ scale }, i) => {
    const length = KNUCKLE.inside + BONES.reduce((sum, bone) => sum + bone * scale, 0);
    parts.on(digitAt(i)).add('cloth', digit(kit, length, FINGER.base, i + side), TONE.suit);
  });
  parts
    .on(digitAt(THUMB_AT))
    .add('cloth', digit(kit, FULL_THUMB, FINGER.base * THUMB_WIDTH, 7), TONE.suit);
  const loop = (z: number) =>
    pipe(
      [
        [-0.034, 0.02, z],
        [-0.034, 0.046, z + 0.001],
        [-0.028, 0.052, z + 0.001],
        [0.028, 0.052, z + 0.001],
        [0.034, 0.046, z + 0.001],
        [0.034, 0.02, z],
        [0.028, 0.014, z - 0.002],
        [-0.028, 0.014, z - 0.002],
        [-0.034, 0.02, z],
      ],
      0.0019,
      6,
    );
  parts.on(hand).add('metal', loop(0.0325), TONE.steel);
}
