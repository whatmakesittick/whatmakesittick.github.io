import {
  BufferAttribute,
  BufferGeometry,
  CatmullRomCurve3,
  Color,
  LatheGeometry,
  TubeGeometry,
  Vector2,
  Vector3,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Point } from '../../../ids';
import type { ForearmActuator } from './layout';
import {
  CENTRAL_ROTARY,
  FOREARM_ACTUATORS,
  FOREARM_LENGTH_M,
  FRAME,
  GUIDE_PLATE_THICKNESS,
  GUIDE_PLATE_Y,
} from './layout';
import { arcShell, coverProfile } from './loft';
import { cylinder, merged, roundedBox } from './shapes';

export interface ForearmGeometries {
  readonly aluminium: BufferGeometry;
  readonly anodised: BufferGeometry;
  readonly covers: BufferGeometry;
  readonly wristLinear: BufferGeometry;
  readonly wristRotary: BufferGeometry;
}

const LATHE_SIDES = 14;
const RING_SIDES = 40;
const RAIL_ANGLES = [Math.PI * 0.3, Math.PI * 0.72, Math.PI * 1.28, Math.PI * 1.7];
const SEAM = Math.PI * 0.022;
const COVER_SPANS: readonly (readonly [number, number])[] = [
  [RAIL_ANGLES[3] - Math.PI * 2 + SEAM, RAIL_ANGLES[0] - SEAM],
  [RAIL_ANGLES[0] + SEAM, RAIL_ANGLES[1] - SEAM],
];
const CRADLE_SPAN = [RAIL_ANGLES[1] + SEAM, RAIL_ANGLES[3] - SEAM] as const;
const COVER = { thickness: 0.0032, bevel: 0.0011 };
const UPPER_COVER: readonly (readonly [number, number])[] = [
  [FRAME.coverOuter, FRAME.coverTop],
  [FRAME.coverOuter, FRAME.coverBottom],
];
const LOWER_COVER: readonly (readonly [number, number])[] = [
  [0.0415, -0.166],
  [0.0398, -0.19],
  [0.0372, -0.214],
];
const CRADLE: readonly (readonly [number, number])[] = [
  [0.0472, FRAME.coverTop],
  [0.0472, -0.165],
  [0.0445, -0.19],
  [0.041, -0.214],
];
const ELBOW_LUG = { x: 0.038, radius: 0.021, thickness: 0.007 };

function lathe(
  points: readonly (readonly [number, number])[],
  sides = LATHE_SIDES,
): BufferGeometry {
  return new LatheGeometry(
    points.map(([r, y]) => new Vector2(r, y)),
    sides,
  );
}

function actuatorBody({ x, z, radius, top, bottom }: ForearmActuator): BufferGeometry {
  const length = top - bottom;
  const band = bottom + length * 0.58;
  return lathe([
    [0, bottom - 0.004],
    [radius * 0.5, bottom - 0.004],
    [radius * 0.55, bottom],
    [radius * 0.86, bottom + 0.0008],
    [radius, bottom + 0.003],
    [radius, band - 0.002],
    [radius * 0.9, band - 0.0012],
    [radius * 0.9, band + 0.0012],
    [radius, band + 0.002],
    [radius, top - 0.003],
    [radius * 0.82, top],
    [0, top],
  ]).translate(x, 0, z);
}

function ring(y: number, radius: number, half: number): BufferGeometry {
  const r = FRAME.ring;
  return lathe(
    [
      [radius - r, y - half],
      [radius + r, y - half],
      [radius + r, y + half],
      [radius - r, y + half],
      [radius - r, y - half],
    ],
    RING_SIDES,
  );
}

function rail(angle: number): BufferGeometry {
  const at = (radius: number, y: number) =>
    new Vector3(radius * Math.cos(angle), y, radius * Math.sin(angle));
  const curve = new CatmullRomCurve3([
    at(FRAME.radius, FRAME.elbowRing),
    at(FRAME.radius, -0.09),
    at(FRAME.radius, FRAME.midRing),
    at((FRAME.radius + FRAME.wristRadius) / 2 + 0.002, -0.2),
    at(FRAME.wristRadius, FRAME.wristRing),
  ]);
  return new TubeGeometry(curve, 18, FRAME.rail, 6, false);
}

function covers(): BufferGeometry[] {
  const upper = coverProfile(UPPER_COVER, COVER.thickness, COVER.bevel);
  const lower = coverProfile(LOWER_COVER, COVER.thickness, COVER.bevel);
  return COVER_SPANS.flatMap(([from, to]) => [
    ...arcShell(upper, from, to),
    ...arcShell(lower, from, to),
  ]);
}

function cradle(): BufferGeometry[] {
  return arcShell(coverProfile(CRADLE, COVER.thickness, COVER.bevel), ...CRADLE_SPAN);
}

function elbowLugs(): BufferGeometry[] {
  return [-1, 1].flatMap((side) => [
    cylinder('x', ELBOW_LUG.radius, ELBOW_LUG.thickness, [side * ELBOW_LUG.x, 0, 0], 24),
    roundedBox([ELBOW_LUG.thickness, 0.024, 0.03], 0.002, [side * ELBOW_LUG.x, -0.014, 0]),
  ]);
}

function bulkhead(): BufferGeometry {
  const y = FRAME.elbowRing;
  return lathe(
    [
      [0, y - 0.003],
      [FRAME.radius - 0.002, y - 0.003],
      [FRAME.radius - 0.002, y + 0.002],
      [0.016, y + 0.004],
      [0, y + 0.004],
    ],
    RING_SIDES,
  );
}

function guidePlate(): BufferGeometry {
  const half = GUIDE_PLATE_THICKNESS / 2;
  return lathe(
    [
      [0, GUIDE_PLATE_Y - half],
      [FRAME.wristRadius - 0.004, GUIDE_PLATE_Y - half],
      [FRAME.wristRadius - 0.003, GUIDE_PLATE_Y + half],
      [0, GUIDE_PLATE_Y + half],
    ],
    RING_SIDES,
  );
}

function wristCollar(): BufferGeometry {
  const y = FRAME.wristRing;
  return lathe(
    [
      [0.012, y - 0.008],
      [0.02, y - 0.008],
      [0.023, y - 0.005],
      [0.023, y + 0.004],
      [0.012, y + 0.004],
      [0.012, y - 0.008],
    ],
    RING_SIDES,
  );
}

function centralRotary(): BufferGeometry {
  const { radius, top, bottom } = CENTRAL_ROTARY;
  const ribs = [0.55, 0.4, 0.25].map((share) => top + (bottom - top) * share);
  const ribPoints = ribs.flatMap((y): [number, number][] => [
    [radius, y - 0.003],
    [radius * 1.08, y - 0.002],
    [radius * 1.08, y + 0.002],
    [radius, y + 0.003],
  ]);
  return lathe(
    [
      [0, bottom],
      [radius * 0.8, bottom],
      [radius, bottom + 0.003],
      ...ribPoints,
      [radius, top - 0.003],
      [radius * 0.85, top],
      [0, top],
    ],
    20,
  );
}

function wristShaft(): BufferGeometry {
  const { shaft, bottom } = CENTRAL_ROTARY;
  const y = (bottom + FRAME.wristRing - 0.008) / 2;
  return cylinder('y', shaft, bottom - FRAME.wristRing + 0.008, [0, y, 0], 12);
}

export interface CoverTones {
  readonly dark: string;
  readonly shell: string;
}

function painted(geometry: BufferGeometry, hex: string): BufferGeometry {
  const { r, g, b } = new Color(hex);
  const count = geometry.getAttribute('position').count;
  const colors = new Float32Array(count * 3);
  for (let i = 0; i < colors.length; i += 3) colors.set([r, g, b], i);
  return geometry.setAttribute('color', new BufferAttribute(colors, 3));
}

function coverSet(tones: CoverTones): BufferGeometry {
  const parts = [painted(merged(covers()), tones.dark), painted(merged(cradle()), tones.shell)];
  const geometry = mergeGeometries(parts) ?? new BufferGeometry();
  parts.forEach((part) => part.dispose());
  return geometry;
}

export function forearmGeometries(tones: CoverTones): ForearmGeometries {
  const wrist = FOREARM_ACTUATORS.filter(({ role }) => role.startsWith('wrist'));
  const hand = FOREARM_ACTUATORS.filter(({ role }) => !role.startsWith('wrist'));
  return {
    aluminium: merged([
      ring(FRAME.elbowRing, FRAME.radius, 0.004),
      ring(FRAME.midRing, FRAME.radius, 0.003),
      ring(FRAME.wristRing, FRAME.wristRadius, 0.003),
      ...RAIL_ANGLES.map(rail),
      ...elbowLugs(),
      guidePlate(),
      bulkhead(),
      wristCollar(),
      wristShaft(),
    ]),
    anodised: merged(hand.map(actuatorBody)),
    covers: coverSet(tones),
    wristLinear: merged(wrist.map(actuatorBody)),
    wristRotary: merged([centralRotary()]),
  };
}

export const FOREARM_LABEL_POINTS: Readonly<Record<string, Point>> = {
  forearmActuators: [-FRAME.coverOuter, -0.09, 0.012],
  wristActuator: [0, CENTRAL_ROTARY.bottom + 0.02, 0],
  cables: [0.012, GUIDE_PLATE_Y + 0.02, 0.014],
  wristEnd: [0, -FOREARM_LENGTH_M, 0],
};
