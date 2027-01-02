import { Float32BufferAttribute, Matrix4 } from 'three';
import type { BufferGeometry } from 'three';
import { FULL_TURN } from '@core/math';
import { RING } from '../../../model/constants';
import { KEY_INDEX, KEY_TAPER_DEG, SEGMENTS } from '../../../model/layout';
import type { SegmentPose } from '../../../ids';
import { merged } from '../context';
import { hash, sweep, v2 } from './geometry';
import type { Angle, Rgb, Window } from './geometry';
import { PIECE_COUNT, STREAK_ROW } from './shading';
import { PIECE_UV } from './textures';

export const R_IN = RING.inner / 2;
export const R_OUT = RING.outer / 2;
const HALF = RING.width / 2;
const JOINT = 0.006;
const PROUD = 0.004;
const TAPER = Math.tan((KEY_TAPER_DEG * Math.PI) / 180);
const RAD = Math.PI / 180;
const STD_SPAN = SEGMENTS[0].spanDeg * RAD;
const GASKET = [R_OUT - 0.17, R_OUT - 0.08] as const;
const GASKET_RGB: Rgb = [0.07, 0.07, 0.075];
const SLOT_DEPTH = 0.45;
const CUT_TONE: Rgb = [0.4, 0.48, 0.6];
const CUT_FADE = 0.55;
const SECTION_UV = { u: 0.23, v: 0.02, dv: 0.09 } as const;
const KEY_TONE: Rgb = [1.24, 1.24, 1.26];
const PROFILE = v2([
  [R_IN + 0.03, -HALF],
  [R_IN, 0.03 - HALF],
  [R_IN, HALF - 0.03],
  [R_IN + 0.03, HALF],
  [R_OUT, HALF],
  [R_OUT, -HALF],
]);

interface Piece {
  from: Angle;
  to: Angle;
  mid: number;
}

function sides(index: number): Piece {
  const { azimuthDeg: az, spanDeg: span } = SEGMENTS[index];
  const key = SEGMENTS[KEY_INDEX];
  const same = (a: number, b: number) => Math.cos((a - b) * RAD) > 0.99999;
  const isKey = index === KEY_INDEX;
  const low = isKey ? -1 : +same(az + span / 2, key.azimuthDeg - key.spanDeg / 2);
  const high = isKey ? 1 : -same(az - span / 2, key.azimuthDeg + key.spanDeg / 2);
  const mid = Math.PI / 2 - az * RAD;
  const half = (span * RAD) / 2;
  return {
    from: (r, z) => mid - half + (low * TAPER * z + JOINT) / r,
    to: (r, z) => mid + half + (high * TAPER * z - JOINT) / r,
    mid,
  };
}

function clipped(piece: Piece, window?: Window): Window | null {
  if (!window) return [piece.from, piece.to];
  const [w0, w1] = window;
  const probe = (R_IN + R_OUT) / 2;
  const shift = Math.round(((w0(probe, 0) + w1(probe, 0)) / 2 - piece.mid) / FULL_TURN) * FULL_TURN;
  const from: Angle = (r, z) => Math.max(piece.from(r, z) + shift, w0(r, z));
  const to: Angle = (r, z) => Math.min(piece.to(r, z) + shift, w1(r, z));
  return to(probe, 0) - from(probe, 0) > 1e-3 ? [from, to] : null;
}

const strip = (points: [number, number][], window: Window, steps: number) =>
  sweep(v2(points), window, { steps, shade: () => GASKET_RGB, uv: () => [0, STREAK_ROW] });

function pieceGeometry(index: number, window: Window, detail: boolean, slot = false) {
  const piece = sides(index);
  const base = 0.9 + 0.1 * hash(index * 7.3);
  const warm = 0.02 * (hash(index * 3.7) - 0.5);
  const tone: Rgb = index === KEY_INDEX ? KEY_TONE : [base + warm, base, base - warm];
  const parts = [
    sweep(PROFILE, window, {
      steps: index === KEY_INDEX ? 2 : detail ? 6 : 4,
      shade: (r, _z, cap) => {
        const depth = 1 - (r - R_IN) / (R_OUT - R_IN);
        const fade = 1 - CUT_FADE * depth;
        if (cap && !slot) {
          const [r0, g0, b0] = CUT_TONE;
          return [tone[0] * r0 * fade, tone[1] * g0 * fade, tone[2] * b0 * fade];
        }
        const k = cap ? 1 - SLOT_DEPTH * depth : 1;
        return [tone[0] * k, tone[1] * k, tone[2] * k];
      },
      uv: (phi, r, z, nr) => {
        if (nr === 0) return [0.5 + z * SECTION_UV.u, SECTION_UV.v + (r - R_IN) * SECTION_UV.dv];
        const v = nr < -0.3 ? PIECE_UV.inner : nr > 0.5 ? PIECE_UV.outer : null;
        const t = (z + HALF) / RING.width;
        return [0.5 - (phi - piece.mid) / STD_SPAN, v ? v[0] + v[1] * t : STREAK_ROW];
      },
    }),
    ...[-1, 1].map((side) => {
      const z = side * (HALF + PROUD);
      return strip(
        [
          [GASKET[0], z],
          [GASKET[1], z],
        ],
        window,
        2,
      );
    }),
  ];
  if (!detail) return parts;
  const [from, to] = window;
  const edge = 0.03 - HALF;
  const lip = PROUD + JOINT;
  const edges: Window[] = [
    [(r, z) => from(r, z) - lip / r, (r, z) => from(r, z) + 0.002 / r],
    [(r, z) => to(r, z) - 0.002 / r, (r, z) => to(r, z) + lip / r],
  ];
  edges.forEach((window) =>
    parts.push(
      strip(
        [
          [GASKET[0], edge],
          [GASKET[1], edge],
          [GASKET[1], -edge],
          [GASKET[0], -edge],
        ],
        window,
        1,
      ),
    ),
  );
  return parts;
}

export function ringGeometry(window?: Window): BufferGeometry {
  const parts: BufferGeometry[] = [];
  SEGMENTS.forEach((_, index) => {
    const clip = clipped(sides(index), window);
    if (clip) parts.push(...pieceGeometry(index, clip, !window));
  });
  return merged(parts);
}

function tagged(piece: BufferGeometry, index: number): BufferGeometry {
  const count = piece.getAttribute('position').count;
  return piece.setAttribute(
    'piece',
    new Float32BufferAttribute(new Float32Array(count).fill(index), 1),
  );
}

export function buildRingGeometry(): BufferGeometry {
  const key = sides(KEY_INDEX);
  const reach = TAPER * HALF + 0.03;
  const gap = strip(
    [
      [R_IN - 0.035, 0],
      [R_IN - 0.012, 0],
      [R_IN - 0.012, 1],
      [R_IN - 0.035, 1],
    ],
    [(r) => key.from(r, 0) - reach / r, (r) => key.to(r, 0) + reach / r],
    2,
  );
  const gapRgb = gap.getAttribute('color');
  gapRgb.array.fill(0.015);
  const parts = SEGMENTS.map((_, index) => {
    const piece = sides(index);
    return tagged(merged(pieceGeometry(index, [piece.from, piece.to], true, true)), index);
  });
  return merged([...parts, tagged(gap, PIECE_COUNT - 1)]);
}

const rotation = new Matrix4();
const offset = new Matrix4();

export function gapMatrix(poses: readonly SegmentPose[], target: Matrix4): Matrix4 {
  const key = poses[KEY_INDEX];
  const closing = poses.every((pose, index) => index === KEY_INDEX || pose.state === 'placed');
  const seated = key.state === 'carried' && key.radial < 0.01;
  const length = seated ? key.z + key.axial - poses[0].z : RING.width;
  if (!closing || key.state === 'placed' || length < 0.01) return target.makeScale(0, 0, 0);
  return target.makeTranslation(0, 0, poses[0].z - HALF).multiply(offset.makeScale(1, 1, length));
}

export function poseMatrix(index: number, pose: SegmentPose, target: Matrix4): Matrix4 {
  if (pose.state === 'hidden') return target.makeScale(0, 0, 0);
  const placed = SEGMENTS[index].azimuthDeg * RAD;
  offset.makeTranslation(-pose.radial * Math.sin(placed), -pose.radial * Math.cos(placed), 0);
  rotation.makeRotationZ(placed - pose.azimuth);
  return target
    .makeTranslation(0, 0, pose.z + pose.axial)
    .multiply(rotation)
    .multiply(offset);
}
