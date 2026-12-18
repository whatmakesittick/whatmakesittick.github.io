import { BufferGeometry, Float32BufferAttribute } from 'three';
import { RING } from '../../../model/constants';
import { SHIELD } from '../../../model/layout';
import { merged } from '../context';
import { rgb } from './geometry';
import type { Rgb } from './geometry';
import { R_IN, R_OUT } from './segments';
import { STREAK_ROW } from './shading';

export type Rz = readonly [r: number, z: number];

export const SKIN_IN = SHIELD.outerDiameter / 2 - SHIELD.thickness;
export const SKIN_OUT = SHIELD.outerDiameter / 2;
export const TAIL_END = SHIELD.sections.tail[1];
export const LINE = { inner: 7.608, outer: 7.642, from: SHIELD.sections.tail[0] } as const;
export const FACE_X = { brush: 0.004, skin: 0.003, flow: 0.006, joint: 0.003 } as const;

const HALF = RING.width / 2;
const SKIN_FROM = SHIELD.sections.tail[0];
const WALL = 0.006;
const EDGE = 0.007;
const JOINT = {
  line: 0.006,
  edge: 0.012,
  gasket: [R_OUT - 0.17, R_OUT - 0.08],
  gasketWidth: 0.024,
} as const;
const CHAMFER = 0.03;
const SKIN_FACE = rgb('#47505a');
const SKIN_EDGE = rgb('#8d969f');
const SKIN_SHADE = rgb('#4b5258');
const LINE_FILL = rgb('#1f3346');
const JOINT_LINE = rgb('#2c2a27');
const GASKET = rgb('#0c0c0d');
const CUT_EDGE = rgb('#fff6e8', 1.6);
const JOINT_UV = [0.25, STREAK_ROW] as const;

function repeat(values: readonly number[], count: number): number[] {
  return Array.from({ length: count }, () => values).flat();
}

export function decal(
  quads: readonly (readonly Rz[])[],
  colour: Rgb,
  x: number = FACE_X.brush,
  uv: readonly [number, number] = [0, 0],
): BufferGeometry {
  const position: number[] = [];
  quads.forEach((quad) => {
    const [a, b, c] = quad;
    const turn = (b[1] - a[1]) * (c[0] - a[0]) - (c[1] - a[1]) * (b[0] - a[0]);
    const order = turn < 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2];
    order.forEach((i) => position.push(x, quad[i][0], quad[i][1]));
  });
  const count = position.length / 3;
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(position, 3));
  geometry.setAttribute('normal', new Float32BufferAttribute(repeat([1, 0, 0], count), 3));
  geometry.setAttribute('uv', new Float32BufferAttribute(repeat(uv, count), 2));
  geometry.setAttribute('color', new Float32BufferAttribute(repeat(colour, count), 3));
  return geometry;
}

export function band(r0: number, r1: number, z0: number, z1: number): Rz[] {
  return [
    [r0, z0],
    [r1, z0],
    [r1, z1],
    [r0, z1],
  ];
}

export function skinFace(): BufferGeometry {
  const strip = (r0: number, r1: number, colour: Rgb) =>
    decal([band(r0, r1, SKIN_FROM, TAIL_END)], colour, FACE_X.skin);
  return merged([
    strip(SKIN_IN, SKIN_IN + EDGE, SKIN_SHADE),
    strip(SKIN_IN + EDGE, LINE.inner - WALL, SKIN_FACE),
    strip(LINE.inner - WALL, LINE.inner, SKIN_SHADE),
    strip(LINE.inner, LINE.outer, LINE_FILL),
    strip(LINE.outer, LINE.outer + WALL, SKIN_SHADE),
    strip(LINE.outer + WALL, SKIN_OUT - EDGE, SKIN_FACE),
    strip(SKIN_OUT - EDGE, SKIN_OUT, SKIN_EDGE),
    decal(
      [
        band(SKIN_IN, LINE.inner - WALL, TAIL_END, TAIL_END + EDGE),
        band(LINE.outer + WALL, SKIN_OUT, TAIL_END, TAIL_END + EDGE),
      ],
      SKIN_EDGE,
      FACE_X.skin + 0.001,
    ),
  ]);
}

export function lineFlow(): BufferGeometry {
  const geometry = decal(
    [band(LINE.inner, LINE.outer, LINE.from, TAIL_END)],
    [1, 1, 1],
    FACE_X.flow,
  );
  const position = geometry.getAttribute('position');
  const uv = Array.from({ length: position.count * 2 }, (_, i) =>
    i % 2 ? position.getZ(i >> 1) : 0.5,
  );
  return geometry.setAttribute('uv', new Float32BufferAttribute(uv, 2));
}

export function ringJoints(): BufferGeometry {
  const edge = decal(
    [band(R_IN, R_IN + JOINT.edge, CHAMFER - HALF, HALF - CHAMFER)],
    CUT_EDGE,
    FACE_X.joint,
    JOINT_UV,
  );
  const parts = [-1, 1].flatMap((side) => {
    const end = side * HALF;
    const inner = (depth: number) => end - side * depth;
    return [
      decal(
        [band(R_IN + CHAMFER, R_OUT, end, inner(JOINT.line))],
        JOINT_LINE,
        FACE_X.joint,
        JOINT_UV,
      ),
      decal(
        [band(JOINT.gasket[0], JOINT.gasket[1], inner(JOINT.line), inner(JOINT.gasketWidth))],
        GASKET,
        FACE_X.joint,
        JOINT_UV,
      ),
    ];
  });
  return merged([edge, ...parts]);
}
