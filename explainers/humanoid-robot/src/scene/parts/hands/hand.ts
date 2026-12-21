import type { BufferGeometry } from 'three';
import { Matrix4, Vector3 } from 'three';
import type { Point } from '../../../ids';
import { slab } from '../geometry/shapes';
import type { Outline } from '../geometry/shapes';
import { WRIST_LEVERS } from './layout';
import { DIGITS, digitBone, HAND_BONE, phalanxOf } from './rig';
import { taperedLoft } from './loft';
import type { Section } from './loft';
import { cylinder, roundedBox } from '../geometry/shapes';
import type { SkinPiece, SkinSource } from './skin';
import { skinSource } from './skin';

type SkinKey = 'link' | 'aluminium' | 'satin' | 'pads' | 'cover' | 'shell';
type Put = (key: SkinKey, geometry: BufferGeometry, bone: number) => void;
type Pair = readonly [number, number];
export type HandSources = Readonly<Record<SkinKey, SkinSource>>;

const DIGIT_SIZES: readonly Pair[] = [
  [0.0172, 0.0152],
  [0.0152, 0.0134],
  [0.0158, 0.0136],
  [0.015, 0.0132],
  [0.0136, 0.0124],
];
const TAPER = 0.92;
const FINGER_TAPER = 0.9;
const KNUCKLE_GAP = 0.0012;
const BARREL_RADIUS = 0.0034;
const BARREL_PROUD = 0.0012;
const COVER_OVER = 0.0008;
const COVER_DEPTH = 0.66;
const COVER_SHIFT = 0.2;
const THUMB_FROM_CANONICAL = new Matrix4().makeBasis(
  new Vector3(0, -1, 0),
  new Vector3(0, 0, -1),
  new Vector3(1, 0, 0),
);
const PALM_OUTLINE: Outline = [
  [-0.019, -0.005],
  [0.02, -0.005],
  [0.031, -0.03],
  [0.0355, -0.062],
  [0.0355, -0.088],
  [-0.0345, -0.088],
  [-0.0345, -0.07],
  [-0.03, -0.034],
];
const PALM_DEPTH = 0.0135;
const RIDGE_BOTTOM = -0.084;
const COVER_FRONT = 0.0066;
const COVER_PLATE = 0.0022;
const COVER_BEVEL = 0.0008;
const COVER_INSET = 0.0035;
const KNUCKLE_LUG_Z = [0.0365, 0.018, 0, -0.0175, -0.0355];
const KNUCKLE_Y = -0.095;

export const PALM_LABEL_POINT: Point = [-PALM_DEPTH - 0.004, -0.05, 0];
export const FINGERTIP_LABEL_POINT: Point = [0.009, -0.012, 0];

function addDigit(put: Put, digit: number): void {
  const [baseWidth, baseDepth] = DIGIT_SIZES[digit];
  for (let p = 0; p < 3; p++) {
    const add = (key: SkinKey, geometry: BufferGeometry) =>
      put(key, digit ? geometry : geometry.applyMatrix4(THUMB_FROM_CANONICAL), digitBone(digit, p));
    const scale = TAPER ** p;
    const tip = p === 2;
    const size = phalanxOf(digit, p).length;
    const width = baseWidth * scale;
    const depth = baseDepth * scale;
    const top = -KNUCKLE_GAP;
    const bottom = tip ? -size : -size + KNUCKLE_GAP;
    const wide = { width, depth, x: 0 };
    const narrow = { width: width * FINGER_TAPER, depth: depth * FINGER_TAPER, x: 0 };
    const cover = (section: Section): Section => ({
      width: section.width + COVER_OVER,
      depth: section.depth * COVER_DEPTH,
      x: -section.depth * COVER_SHIFT,
    });
    const coverDepth = depth * COVER_DEPTH;
    add(
      'link',
      taperedLoft(wide, narrow, [top, bottom], [depth / 2, tip ? depth * 0.42 : depth / 2]),
    );
    add('aluminium', cylinder('z', BARREL_RADIUS * scale, width + BARREL_PROUD, 12));
    if (tip) {
      const pad = taperedLoft(
        { width: width * 0.9, depth: depth * 0.5, x: depth * 0.3 },
        { width: narrow.width * 0.94, depth: narrow.depth * 0.62, x: narrow.depth * 0.26 },
        [-size * 0.3, -size - 0.0012],
        [depth * 0.25, depth * 0.3],
      );
      add('pads', pad);
    }
    add(
      'shell',
      taperedLoft(
        cover(wide),
        cover(narrow),
        [top - 0.0006, bottom + 0.0006],
        [coverDepth / 2, tip ? coverDepth * 0.6 : coverDepth / 2],
      ),
    );
  }
}

function palmLoft(x: number, depth: number, widths: Pair, span: Pair, domes: Pair, power: number) {
  const [top, bottom] = widths.map((width) => ({ width, depth, x }));
  return taperedLoft(top, bottom, span, domes, power);
}

function lever([x, y, z]: Point): BufferGeometry {
  const radial = Math.hypot(x, z);
  const size: Point = [
    (Math.abs(x) / radial) * 0.016 + 0.005,
    0.007,
    (Math.abs(z) / radial) * 0.016 + 0.005,
  ];
  return roundedBox(size, 0.0018, [x * 0.78, y, z * 0.78]);
}

function addPalm(put: Put): void {
  const add = (key: SkinKey, geometry: BufferGeometry) => put(key, geometry, HAND_BONE);
  const pair = (size: Point, radius: number, [x, y, z]: Point) =>
    [-1, 1].map((side) => roundedBox(size, radius, [x, y, side * z], 1));
  KNUCKLE_LUG_Z.slice(0, -1).forEach((z, i) => {
    const length = -0.026 - RIDGE_BOTTOM - i * 0.004;
    const centre: Point = [-0.0158, RIDGE_BOTTOM + length / 2, (z + KNUCKLE_LUG_Z[i + 1]) / 2];
    add('link', roundedBox([0.004, length, 0.0085], 0.0018, centre));
  });
  add('shell', palmLoft(-0.0128, 0.0176, [0.05, 0.0745], [-0.006, -0.0905], [0.006, 0.0075], 2.3));
  add(
    'satin',
    palmLoft(-0.0088, PALM_DEPTH, [0.046, 0.07], [-0.004, -0.089], [0.004, 0.0055], 3.2),
  );
  add('satin', roundedBox([0.02, 0.036, 0.024], 0.0085, [0.0115, -0.034, 0.0205]));
  [
    ...pair([0.0072, 0.074, 0.0036], 0.0012, [0.0016, -0.046, 0.0322]),
    ...KNUCKLE_LUG_Z.map((z) =>
      roundedBox([0.012, 0.015, 0.0022], 0.0009, [-0.0015, KNUCKLE_Y + 0.002, z], 1),
    ),
    ...pair([0.014, 0.017, 0.0042], 0.0016, [-0.004, -0.0035, 0.0172]),
    cylinder('z', 0.0017, 0.075, 10, [0, KNUCKLE_Y, 0]),
    cylinder('z', 0.0036, 0.03, 12),
    cylinder('x', 0.0036, 0.024, 12),
    cylinder('y', 0.0088, 0.009, 20, phalanxOf(0, 0).offset),
    ...WRIST_LEVERS.map(lever),
  ].forEach((geometry) => add('aluminium', geometry));
  const outline = PALM_OUTLINE.map(([z, y]): Pair => [
    z * (1 - COVER_INSET * 8),
    y + (y > -0.02 ? -COVER_INSET : COVER_INSET),
  ]);
  const cover = slab(outline, COVER_PLATE, COVER_BEVEL, 2);
  add('cover', cover.translate(COVER_FRONT - COVER_BEVEL, 0, 0));
}

export function handSources(): HandSources {
  const pieces: Record<SkinKey, SkinPiece[]> = {
    link: [],
    aluminium: [],
    satin: [],
    pads: [],
    cover: [],
    shell: [],
  };
  const put: Put = (key, geometry, bone) => pieces[key].push({ geometry, bone });
  addPalm(put);
  DIGITS.forEach((_, digit) => addDigit(put, digit));
  return {
    link: skinSource(pieces.link),
    aluminium: skinSource(pieces.aluminium),
    satin: skinSource(pieces.satin),
    pads: skinSource(pieces.pads),
    cover: skinSource(pieces.cover),
    shell: skinSource(pieces.shell),
  };
}
