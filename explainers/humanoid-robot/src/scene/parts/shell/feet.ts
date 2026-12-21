import type { BufferGeometry } from 'three';
import { FOOT } from '../../../model/skeleton';
import { cylinder, merged, slab } from '../geometry/shapes';
import type { Outline } from '../geometry/shapes';
import { loft, ring } from './loft';

type Point2 = readonly [number, number];
type Plan = (z: number) => number;

const HINGE_Z = FOOT.toeHingeZ;
const HINGE_Y = FOOT.toeHingeY;
const SOLE_Y = FOOT.soleY;
const TOE_TIP = FOOT.toeTipZ - HINGE_Z;
const CUP_RADIUS = 0.042;
const CUP_TOP = 0.035;
const TOE_BACK = 0.0375;
const SHOE_BEVEL = 0.005;
const TOE_WIDTH = 0.086;
const SOLE_THICKNESS = 0.013;
const SOLE_BEVEL = 0.003;
const EAR = { radius: 0.013, reach: 0.05, thickness: 0.0035 } as const;
const ARC_STEPS = 10;
const DENSE_STEP = 0.004;
const COLLAR_RINGS = [
  ring(-0.07, 0.05, 0.056, 0.002, 2.6),
  ring(-0.055, 0.051, 0.057, 0.001, 2.6),
  ring(-0.036, 0.047, 0.053, 0, 2.4),
];
const COLLAR = { front: -0.064, back: -0.047, height: 0.013 } as const;

function densified(points: Outline): Point2[] {
  return points.flatMap((point, i) => {
    const next = points[(i + 1) % points.length];
    const length = Math.hypot(next[0] - point[0], next[1] - point[1]);
    const steps = Math.max(1, Math.ceil(length / DENSE_STEP));
    return Array.from({ length: steps }, (_, k): Point2 => {
      const t = k / steps;
      return [point[0] + (next[0] - point[0]) * t, point[1] + (next[1] - point[1]) * t];
    });
  });
}

function roundEnd(distance: number, length: number, least: number): number {
  if (distance >= length) return 1;
  const u = 1 - Math.max(0, distance) / length;
  return least + (1 - least) * Math.sqrt(1 - u * u);
}

const shoePlan: Plan = (z) => roundEnd(z - FOOT.heelZ, 0.05, 0.62);
const toePlan: Plan = (z) => roundEnd(TOE_TIP - z, TOE_TIP - 0.004, 0.5);

function across(points: Outline, width: number, bevel: number, plan?: Plan): BufferGeometry {
  const geometry = slab(densified(points), width, bevel, 3).translate(width / 2 - bevel, 0, 0);
  geometry.deleteAttribute('uv');
  if (!plan) return geometry;
  const position = geometry.getAttribute('position');
  for (let i = 0; i < position.count; i += 1) {
    position.setX(i, position.getX(i) * plan(position.getZ(i)));
  }
  geometry.computeVertexNormals();
  return geometry;
}

function arc(radius: number, fromY: number, toY: number, cz: number, cy: number): Point2[] {
  return Array.from({ length: ARC_STEPS + 1 }, (_, i): Point2 => {
    const y = fromY + ((toY - fromY) * i) / ARC_STEPS;
    return [cz - Math.sqrt(Math.max(0, radius * radius - y * y)), cy + y];
  });
}

function collarBottom(angle: number): number {
  return COLLAR.front + (COLLAR.back - COLLAR.front) * ((1 - Math.cos(angle)) / 2);
}

export function shoeGeometry(): BufferGeometry {
  const b = SHOE_BEVEL;
  const top = HINGE_Y + CUP_TOP - b;
  const bottom = SOLE_Y + SOLE_THICKNESS + b;
  const outline: Point2[] = [
    [FOOT.heelZ + 0.012, bottom],
    ...arc(CUP_RADIUS + b, bottom - HINGE_Y, top - HINGE_Y, HINGE_Z, HINGE_Y),
    [0.075, -0.068],
    [0.04, -0.06],
    [0.0, -0.056],
    [-0.03, -0.05],
    [FOOT.heelZ + 0.006, -0.042],
    [FOOT.heelZ + b, -0.052],
    [FOOT.heelZ + b, bottom + 0.012],
  ];
  const collar = loft({
    rings: COLLAR_RINGS,
    rows: 4,
    columns: 48,
    wall: 0.008,
    bevel: 0.003,
    bottom: collarBottom,
    top: (angle) => collarBottom(angle) + COLLAR.height,
  });
  return merged([across(outline, FOOT.width, b, shoePlan), collar]);
}

export function soleGeometry(): BufferGeometry {
  const front = HINGE_Z - CUP_RADIUS - 0.002 - SOLE_BEVEL;
  const top = SOLE_Y + SOLE_THICKNESS - SOLE_BEVEL;
  const bottom = SOLE_Y + SOLE_BEVEL;
  const heel = FOOT.heelZ + SOLE_BEVEL;
  const outline: Outline = [
    [heel + 0.006, bottom],
    [front, bottom],
    [front, top],
    [heel, top],
    [heel, bottom + 0.004],
  ];
  return across(outline, FOOT.width + 0.006, SOLE_BEVEL, shoePlan);
}

export function toeGeometry(): BufferGeometry {
  const b = 0.003;
  const bottom = SOLE_Y + SOLE_THICKNESS * 0.7 - HINGE_Y + b;
  const tip = TOE_TIP - b;
  const outline: Outline = [
    ...arc(TOE_BACK - b, bottom, 0.03, 0, 0),
    [0.0, 0.028],
    [0.024, 0.02],
    [tip - 0.008, 0.009],
    [tip, -0.001],
    [tip - 0.004, bottom],
  ];
  return across(outline, TOE_WIDTH, b, toePlan);
}

export function toeSoleGeometry(): BufferGeometry {
  const bottom = SOLE_Y - HINGE_Y + SOLE_BEVEL;
  const top = bottom + SOLE_THICKNESS * 0.7 - SOLE_BEVEL;
  const back = -Math.sqrt(TOE_BACK * TOE_BACK - bottom * bottom) + 0.004;
  const tip = FOOT.toeTipZ - HINGE_Z - SOLE_BEVEL;
  const outline: Outline = [
    [back, bottom],
    [tip - 0.006, bottom],
    [tip, top],
    [back, top],
  ];
  return across(outline, TOE_WIDTH + 0.004, SOLE_BEVEL, toePlan);
}

export function hingeGeometry(): BufferGeometry {
  const ear: Point2[] = [
    [HINGE_Z - EAR.reach, HINGE_Y - EAR.radius],
    [HINGE_Z - EAR.reach, HINGE_Y + EAR.radius + 0.004],
    ...Array.from({ length: ARC_STEPS + 1 }, (_, i): Point2 => {
      const angle = Math.PI / 2 - (Math.PI * i) / ARC_STEPS;
      return [HINGE_Z + EAR.radius * Math.cos(angle), HINGE_Y + EAR.radius * Math.sin(angle)];
    }),
  ];
  const x = FOOT.width / 2 - EAR.thickness / 2 + 0.001;
  return merged([
    cylinder('x', 0.0075, FOOT.width + 0.004, 20, [0, HINGE_Y, HINGE_Z]),
    ...[-1, 1].map((side) => across(ear, EAR.thickness, 0.001).translate(side * x, 0, 0)),
  ]);
}
