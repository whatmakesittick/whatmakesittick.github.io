import type { BufferGeometry } from 'three';
import { ExtrudeGeometry, Matrix4, Shape, Vector3 } from 'three';
import type { Point } from '../../../ids';
import { WRIST_LEVERS } from './layout';
import { DIGITS, digitBone, HAND_BONE, rightSegment, segmentEnd, segmentOffset } from './rig';
import { taperedLoft } from './loft';
import { clean, cylinder, merged, roundedBox } from './shapes';
import type { SkinSource } from './skin';
import { skinSource } from './skin';

export interface HandSources {
  readonly link: SkinSource;
  readonly aluminium: SkinSource;
  readonly satin: SkinSource;
  readonly pads: SkinSource;
  readonly cover: SkinSource;
  readonly shell: SkinSource;
}

interface Piece {
  readonly geometry: BufferGeometry;
  readonly bone: number;
}

interface PalmLoft {
  readonly x: number;
  readonly depth: number;
  readonly widths: readonly [number, number];
  readonly span: readonly [number, number];
  readonly domes: readonly [number, number];
}

interface DigitShape {
  readonly width: number;
  readonly depth: number;
}

const DIGIT_SHAPES: Readonly<Record<(typeof DIGITS)[number], DigitShape>> = {
  Thumb: { width: 0.0172, depth: 0.0152 },
  Index: { width: 0.0152, depth: 0.0134 },
  Middle: { width: 0.0158, depth: 0.0136 },
  Ring: { width: 0.015, depth: 0.0132 },
  Little: { width: 0.0136, depth: 0.0124 },
};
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
const PALM_OUTLINE: readonly (readonly [number, number])[] = [
  [-0.019, -0.005],
  [0.02, -0.005],
  [0.031, -0.03],
  [0.0355, -0.062],
  [0.0355, -0.088],
  [-0.0345, -0.088],
  [-0.0345, -0.07],
  [-0.03, -0.034],
];
const PALM_BACK: PalmLoft = {
  x: -0.0088,
  depth: 0.0135,
  widths: [0.046, 0.07],
  span: [-0.004, -0.089],
  domes: [0.004, 0.0055],
};
const PALM_SHELL: PalmLoft = {
  x: -0.0128,
  depth: 0.0176,
  widths: [0.05, 0.0745],
  span: [-0.006, -0.0905],
  domes: [0.006, 0.0075],
};
const BOX_SECTION = 3.2;
const BACK_DOME = 2.3;
const RIDGE = { x: -0.0158, depth: 0.004, width: 0.0085, top: -0.026, bottom: -0.084 };
const PALM_COVER = { front: 0.0066, depth: 0.0022, bevel: 0.0008, inset: 0.0035 };
const KNUCKLE_LUG_Z = [0.0365, 0.018, 0, -0.0175, -0.0355];
const KNUCKLE_Y = -0.095;
const THUMB_BASE = segmentOffset(rightSegment('Thumb1'));

export const PALM_LABEL_POINT: Point = [-PALM_BACK.depth - 0.004, -0.05, 0];
export const FINGERTIP_LABEL_POINT: Point = [0.009, -0.012, 0];

function length(digit: string, phalanx: number): number {
  const [x, y, z] = segmentEnd(rightSegment(`${digit}${phalanx + 1}`));
  return Math.hypot(x, y, z);
}

function phalanx(shape: DigitShape, size: number, tip: boolean, scale: number) {
  const width = shape.width * scale;
  const depth = shape.depth * scale;
  const top = -KNUCKLE_GAP;
  const bottom = tip ? -size : -size + KNUCKLE_GAP;
  const narrow = { width: width * FINGER_TAPER, depth: depth * FINGER_TAPER, x: 0 };
  const body = taperedLoft(
    { width, depth, x: 0 },
    narrow,
    [top, bottom],
    [depth / 2, tip ? depth * 0.42 : depth / 2],
  );
  const cover = (section: { width: number; depth: number }) => ({
    width: section.width + COVER_OVER,
    depth: section.depth * COVER_DEPTH,
    x: -section.depth * COVER_SHIFT,
  });
  const coverDepth = depth * COVER_DEPTH;
  const plate = taperedLoft(
    cover({ width, depth }),
    cover(narrow),
    [top - 0.0006, bottom + 0.0006],
    [coverDepth / 2, tip ? coverDepth * 0.6 : coverDepth / 2],
  );
  const barrel = cylinder('z', BARREL_RADIUS * scale, width + BARREL_PROUD, [0, 0, 0], 12);
  const pad = tip
    ? [
        taperedLoft(
          { width: width * 0.9, depth: depth * 0.5, x: depth * 0.3 },
          { width: narrow.width * 0.94, depth: narrow.depth * 0.62, x: narrow.depth * 0.26 },
          [-size * 0.3, -size - 0.0012],
          [depth * 0.25, depth * 0.3],
        ),
      ]
    : [];
  return { body, barrel, pad, plate };
}

function digitPieces(digit: (typeof DIGITS)[number], index: number) {
  const shape = DIGIT_SHAPES[digit];
  const frame = digit === 'Thumb' ? THUMB_FROM_CANONICAL : new Matrix4();
  const pieces = {
    link: [] as Piece[],
    satin: [] as Piece[],
    aluminium: [] as Piece[],
    shell: [] as Piece[],
  };
  const pads: Piece[] = [];
  for (let p = 0; p < 3; p++) {
    const bone = digitBone(index, p);
    const part = phalanx(shape, length(digit, p), p === 2, TAPER ** p);
    const put = (geometry: BufferGeometry) => ({ geometry: geometry.applyMatrix4(frame), bone });
    pieces.link.push(put(part.body));
    pieces.aluminium.push(put(part.barrel));
    part.pad.forEach((pad) => pads.push(put(pad)));
    pieces.shell.push(put(part.plate));
  }
  return { ...pieces, pads };
}

function palmShape(inset: number): Shape {
  const shape = new Shape();
  PALM_OUTLINE.forEach(([z, y], i) => {
    const point: [number, number] = [z * (1 - inset * 8), y + (y > -0.02 ? -inset : inset)];
    if (i === 0) shape.moveTo(...point);
    else shape.lineTo(...point);
  });
  shape.closePath();
  return shape;
}

function palmSlab(front: number, depth: number, bevel: number, inset: number): BufferGeometry {
  const geometry = new ExtrudeGeometry(palmShape(inset), {
    depth: depth - 2 * bevel,
    bevelEnabled: true,
    bevelSize: bevel,
    bevelThickness: bevel,
    bevelSegments: 2,
  });
  return geometry.rotateY(-Math.PI / 2).translate(front - bevel, 0, 0);
}

function palmLoft({ x, depth, widths, span, domes }: PalmLoft, power: number): BufferGeometry {
  const [top, bottom] = widths.map((width) => ({ width, depth, x }));
  return taperedLoft(top, bottom, span, domes, power);
}

function palmPieces() {
  const hand = (geometry: BufferGeometry): Piece => ({ geometry, bone: HAND_BONE });
  const rails = [-1, 1].map((side) =>
    roundedBox([0.0072, 0.074, 0.0036], 0.0012, [0.0016, -0.046, side * 0.0322], 1),
  );
  const lugs = KNUCKLE_LUG_Z.map((z) =>
    roundedBox([0.012, 0.015, 0.0022], 0.0009, [-0.0015, KNUCKLE_Y + 0.002, z], 1),
  );
  const yoke = [-1, 1].map((side) =>
    roundedBox([0.014, 0.017, 0.0042], 0.0016, [-0.004, -0.0035, side * 0.0172], 1),
  );
  const ridges = KNUCKLE_LUG_Z.slice(0, -1).map((z, i) => {
    const centre = (z + KNUCKLE_LUG_Z[i + 1]) / 2;
    const length = RIDGE.top - RIDGE.bottom - i * 0.004;
    return roundedBox([RIDGE.depth, length, RIDGE.width], 0.0018, [
      RIDGE.x,
      RIDGE.bottom + length / 2,
      centre,
    ]);
  });
  return {
    link: ridges.map(hand),
    shell: [hand(palmLoft(PALM_SHELL, BACK_DOME))],
    satin: [
      hand(palmLoft(PALM_BACK, BOX_SECTION)),
      hand(roundedBox([0.02, 0.036, 0.024], 0.0085, [0.0115, -0.034, 0.0205])),
    ],
    aluminium: [
      ...rails,
      ...lugs,
      ...yoke,
      cylinder('z', 0.0017, 0.075, [0, KNUCKLE_Y, 0], 10),
      cylinder('z', 0.0036, 0.03, [0, 0, 0], 12),
      cylinder('x', 0.0036, 0.024, [0, 0, 0], 12),
      cylinder('y', 0.0088, 0.009, [THUMB_BASE[0], THUMB_BASE[1], THUMB_BASE[2]], 20),
      ...WRIST_LEVERS.map(lever),
    ].map(hand),
    cover: [hand(palmSlab(PALM_COVER.front, PALM_COVER.depth, PALM_COVER.bevel, PALM_COVER.inset))],
  };
}

function lever([x, y, z]: Point): BufferGeometry {
  const radial = Math.hypot(x, z);
  const size: Point = [Math.abs(x) / radial, 0, Math.abs(z) / radial];
  return roundedBox([size[0] * 0.016 + 0.005, 0.007, size[2] * 0.016 + 0.005], 0.0018, [
    x * 0.78,
    y,
    z * 0.78,
  ]);
}

function source(pieces: readonly Piece[]): SkinSource {
  const geometries = pieces.map(({ geometry }) => clean(geometry));
  const counts = geometries.map((geometry) => geometry.getAttribute('position').count);
  return skinSource(
    merged(geometries),
    pieces.map(({ bone }) => bone),
    counts,
  );
}

export function handSources(): HandSources {
  const palm = palmPieces();
  const digits = DIGITS.map(digitPieces);
  return {
    link: source([...palm.link, ...digits.flatMap(({ link }) => link)]),
    aluminium: source([...palm.aluminium, ...digits.flatMap(({ aluminium }) => aluminium)]),
    satin: source([...palm.satin, ...digits.flatMap(({ satin }) => satin)]),
    pads: source(digits.flatMap(({ pads }) => pads)),
    cover: source(palm.cover),
    shell: source([...palm.shell, ...digits.flatMap(({ shell }) => shell)]),
  };
}
