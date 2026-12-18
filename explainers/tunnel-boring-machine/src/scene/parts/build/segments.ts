import { Float32BufferAttribute, Matrix4 } from 'three';
import type { BufferGeometry } from 'three';
import { RING } from '../../../model/constants';
import { KEY_INDEX, KEY_TAPER_DEG, SEGMENTS } from '../../../model/layout';
import type { SegmentPose } from '../../../ids';
import { merged } from '../context';
import { KEPT, REMOVED, TAU, hash, sweep, v2 } from './geometry';
import type { Angle, Rgb, Window } from './geometry';
import { PIECE_COUNT, STREAK_ROW } from './shading';
import { PIECE_UV } from './textures';

export const R_IN = RING.inner / 2;
export const R_OUT = RING.outer / 2;
const HALF = RING.width / 2;
const CHAMFER = 0.03;
const JOINT = 0.006;
const TAPER = Math.tan((KEY_TAPER_DEG * Math.PI) / 180);
const STD_SPAN = (SEGMENTS[0].spanDeg * Math.PI) / 180;
const GASKET = { r: [R_OUT - 0.17, R_OUT - 0.08], proud: 0.004 } as const;
const GASKET_RGB: Rgb = [0.07, 0.07, 0.075];
const GAP_RGB: Rgb = [0.015, 0.015, 0.02];
const GAP_INDEX = PIECE_COUNT - 1;
const SLOT_DEPTH = 0.45;
const KEY_TONE: Rgb = [1.24, 1.24, 1.26];

const PROFILE = v2([
  [R_IN + CHAMFER, -HALF],
  [R_IN, -HALF + CHAMFER],
  [R_IN, HALF - CHAMFER],
  [R_IN + CHAMFER, HALF],
  [R_OUT, HALF],
  [R_OUT, -HALF],
]);

export type RingCut = 'whole' | 'kept' | 'removed';

interface PieceSides {
  from: Angle;
  to: Angle;
  mid: number;
}

function sides(index: number): PieceSides {
  const { azimuthDeg, spanDeg } = SEGMENTS[index];
  const centre = Math.PI / 2 - (azimuthDeg * Math.PI) / 180;
  const half = (spanDeg * Math.PI) / 360;
  const key = SEGMENTS[KEY_INDEX];
  const keyLow = Math.PI / 2 - ((key.azimuthDeg + key.spanDeg / 2) * Math.PI) / 180;
  const keyHigh = keyLow + (key.spanDeg * Math.PI) / 180;
  const near = (a: number, b: number) =>
    Math.abs(Math.cos(a) - Math.cos(b)) + Math.abs(Math.sin(a) - Math.sin(b)) < 1e-3;
  const lowTaper = index === KEY_INDEX ? -1 : near(centre - half, keyHigh) ? 1 : 0;
  const highTaper = index === KEY_INDEX ? 1 : near(centre + half, keyLow) ? -1 : 0;
  return {
    from: (r, z) => centre - half + (lowTaper * TAPER * z + JOINT) / r,
    to: (r, z) => centre + half + (highTaper * TAPER * z - JOINT) / r,
    mid: centre,
  };
}

function clipped(piece: PieceSides, window: Window | null): Window | null {
  if (!window) return [piece.from, piece.to];
  const [w0, w1] = window;
  const probe = (R_IN + R_OUT) / 2;
  const centreW = (w0(probe, 0) + w1(probe, 0)) / 2;
  const shift = Math.round((centreW - piece.mid) / TAU) * TAU;
  const from: Angle = (r, z) => Math.max(piece.from(r, z) + shift, w0(r, z));
  const to: Angle = (r, z) => Math.min(piece.to(r, z) + shift, w1(r, z));
  return to(probe, 0) - from(probe, 0) > 1e-3 ? [from, to] : null;
}

function pieceTone(index: number, ring: number): Rgb {
  if (index === KEY_INDEX) return KEY_TONE;
  const base = 0.9 + 0.1 * hash(index * 7.3 + ring * 13.1);
  const warm = 0.02 * (hash(index * 3.7 + ring) - 0.5);
  return [base + warm, base, base - warm];
}

function pieceGeometry(
  index: number,
  window: Window,
  detail: boolean,
  slot = false,
): BufferGeometry[] {
  const piece = sides(index);
  const tone = pieceTone(index, 0);
  const uv = (phi: number, _r: number, z: number, nr: number) => {
    const t = (z + HALF) / RING.width;
    const v = nr < -0.3 ? PIECE_UV.inner : nr > 0.5 ? PIECE_UV.outer : null;
    return [0.5 - (phi - piece.mid) / STD_SPAN, v ? v[0] + v[1] * t : STREAK_ROW] as const;
  };
  const shade = (r: number, _z: number, cap: boolean): Rgb => {
    if (!cap || !slot) return tone;
    const depth = 1 - SLOT_DEPTH * (1 - (r - R_IN) / (R_OUT - R_IN));
    return [tone[0] * depth, tone[1] * depth, tone[2] * depth];
  };
  const parts = [sweep(PROFILE, window, { steps: index === KEY_INDEX ? 2 : 6, shade, uv })];
  [-1, 1].forEach((side) => {
    const z = side * (HALF + GASKET.proud);
    parts.push(
      sweep(
        v2([
          [GASKET.r[0], z],
          [GASKET.r[1], z],
        ]),
        window,
        {
          steps: 2,
          caps: false,
          shade: () => GASKET_RGB,
          uv: () => [0, 0],
        },
      ),
    );
  });
  if (!detail) return parts;
  const strip = v2([
    [GASKET.r[0], -HALF + 0.03],
    [GASKET.r[1], -HALF + 0.03],
    [GASKET.r[1], HALF - 0.03],
    [GASKET.r[0], HALF - 0.03],
  ]);
  const [from, to] = window;
  const edges: Window[] = [
    [(r, z) => from(r, z) - (GASKET.proud + JOINT) / r, (r, z) => from(r, z) + 0.002 / r],
    [(r, z) => to(r, z) - 0.002 / r, (r, z) => to(r, z) + (GASKET.proud + JOINT) / r],
  ];
  edges.forEach((edge) =>
    parts.push(sweep(strip, edge, { steps: 1, shade: () => GASKET_RGB, uv: () => [0, 0] })),
  );
  return parts;
}

const WINDOWS: Record<RingCut, Window | null> = { whole: null, kept: KEPT, removed: REMOVED };

export function ringGeometry(cut: RingCut, detail: boolean): BufferGeometry {
  const parts: BufferGeometry[] = [];
  SEGMENTS.forEach((_, index) => {
    const window = clipped(sides(index), WINDOWS[cut]);
    if (window) parts.push(...pieceGeometry(index, window, detail));
  });
  return merged(parts);
}

function gapGeometry(): BufferGeometry {
  const key = sides(KEY_INDEX);
  const reach = TAPER * HALF + 0.03;
  return sweep(
    v2([
      [R_IN - 0.035, 0],
      [R_IN - 0.012, 0],
      [R_IN - 0.012, 1],
      [R_IN - 0.035, 1],
    ]),
    [(r) => key.from(r, 0) - reach / r, (r) => key.to(r, 0) + reach / r],
    { steps: 2, shade: () => GAP_RGB, uv: () => [0, STREAK_ROW] },
  );
}

function tagged(piece: BufferGeometry, index: number): BufferGeometry {
  const count = piece.getAttribute('position').count;
  return piece.setAttribute(
    'piece',
    new Float32BufferAttribute(new Float32Array(count).fill(index), 1),
  );
}

export function buildRingGeometry(): BufferGeometry {
  const parts = SEGMENTS.map((_, index) =>
    tagged(merged(pieceGeometry(index, [sides(index).from, sides(index).to], true, true)), index),
  );
  parts.push(tagged(gapGeometry(), GAP_INDEX));
  return merged(parts);
}

const rotation = new Matrix4();
const offset = new Matrix4();

export function gapMatrix(poses: readonly SegmentPose[], target: Matrix4): Matrix4 {
  const key = poses[KEY_INDEX];
  const closing = poses.every((pose, index) => index === KEY_INDEX || pose.state === 'placed');
  if (!closing || key.state === 'placed') return target.makeScale(0, 0, 0);
  const back = poses[0].z - HALF;
  const seated = key.state === 'carried' && key.radial < 0.01;
  const length = seated ? key.z + key.axial - poses[0].z : RING.width;
  if (length < 0.01) return target.makeScale(0, 0, 0);
  return target.makeTranslation(0, 0, back).multiply(offset.makeScale(1, 1, length));
}

export function poseMatrix(index: number, pose: SegmentPose, target: Matrix4): Matrix4 {
  if (pose.state === 'hidden') return target.makeScale(0, 0, 0);
  const placed = (SEGMENTS[index].azimuthDeg * Math.PI) / 180;
  offset.makeTranslation(-pose.radial * Math.sin(placed), -pose.radial * Math.cos(placed), 0);
  rotation.makeRotationZ(placed - pose.azimuth);
  return target
    .makeTranslation(0, 0, pose.z + pose.axial)
    .multiply(rotation)
    .multiply(offset);
}
