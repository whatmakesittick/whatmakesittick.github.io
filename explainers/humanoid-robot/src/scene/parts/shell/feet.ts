import { CylinderGeometry, ExtrudeGeometry, Shape } from 'three';
import type { BufferGeometry } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { FOOT } from '../../../model/skeleton';
import { loft } from './loft';
import type { Ring } from './loft';

type Point2 = readonly [number, number];

const HINGE_Z = FOOT.toeHingeZ;
const HINGE_Y = FOOT.toeHingeY;
const SOLE_Y = FOOT.soleY;
const CUP = { radius: 0.042, top: 0.035 } as const;
const TOE_BACK = 0.0375;
const SHOE_BEVEL = 0.005;
const SHOE_WIDTH = FOOT.width;
const TOE_WIDTH = 0.086;
const SOLE = { thickness: 0.013, width: FOOT.width + 0.006, bevel: 0.003 } as const;
const PIN = { radius: 0.0075, length: SHOE_WIDTH + 0.004 } as const;
const EAR = { radius: 0.013, reach: 0.05, thickness: 0.0035 } as const;
const ARC_STEPS = 10;
const DENSE_STEP = 0.004;
const HEEL_ROUND = { length: 0.05, least: 0.62 } as const;
const TOE_ROUND = { start: 0.004, least: 0.5 } as const;
const COLLAR_RINGS: readonly Ring[] = [
  { y: -0.07, rx: 0.05, rz: 0.056, cz: 0.002, power: 2.6 },
  { y: -0.055, rx: 0.051, rz: 0.057, cz: 0.001, power: 2.6 },
  { y: -0.036, rx: 0.047, rz: 0.053, power: 2.4 },
];
const COLLAR = { front: -0.064, back: -0.047, height: 0.013, wall: 0.008, bevel: 0.003 } as const;

type Plan = (z: number) => number;

function densified(points: readonly Point2[]): Point2[] {
  const result: Point2[] = [];
  points.forEach((point, i) => {
    const next = points[(i + 1) % points.length];
    const steps = Math.max(
      1,
      Math.ceil(Math.hypot(next[0] - point[0], next[1] - point[1]) / DENSE_STEP),
    );
    for (let k = 0; k < steps; k += 1) {
      const t = k / steps;
      result.push([point[0] + (next[0] - point[0]) * t, point[1] + (next[1] - point[1]) * t]);
    }
  });
  return result;
}

function warped(geometry: BufferGeometry, plan: Plan): BufferGeometry {
  const position = geometry.getAttribute('position');
  for (let i = 0; i < position.count; i += 1) {
    position.setX(i, position.getX(i) * plan(position.getZ(i)));
  }
  geometry.computeVertexNormals();
  return geometry;
}

function roundEnd(distance: number, length: number, least: number): number {
  if (distance >= length) return 1;
  const u = 1 - Math.max(0, distance) / length;
  return least + (1 - least) * Math.sqrt(1 - u * u);
}

function shoePlan(z: number): number {
  return roundEnd(z - FOOT.heelZ, HEEL_ROUND.length, HEEL_ROUND.least);
}

function toePlan(z: number): number {
  const tip = FOOT.toeTipZ - HINGE_Z;
  return roundEnd(tip - z, tip - TOE_ROUND.start, TOE_ROUND.least);
}

function arc(radius: number, fromY: number, toY: number, cz: number, cy: number): Point2[] {
  const points: Point2[] = [];
  for (let i = 0; i <= ARC_STEPS; i += 1) {
    const y = fromY + ((toY - fromY) * i) / ARC_STEPS;
    points.push([cz - Math.sqrt(Math.max(0, radius * radius - y * y)), cy + y]);
  }
  return points;
}

function shapeOf(points: readonly Point2[]): Shape {
  const shape = new Shape();
  points.forEach(([z, y], i) => (i === 0 ? shape.moveTo(z, y) : shape.lineTo(z, y)));
  shape.closePath();
  return shape;
}

function extrudeAcross(points: readonly Point2[], width: number, bevel: number): BufferGeometry {
  const geometry = new ExtrudeGeometry(shapeOf(densified(points)), {
    depth: width - 2 * bevel,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 3,
    curveSegments: 6,
  });
  geometry.rotateY(-Math.PI / 2);
  geometry.translate(width / 2 - bevel, 0, 0);
  geometry.deleteAttribute('uv');
  return geometry;
}

function shoeOutline(): Point2[] {
  const b = SHOE_BEVEL;
  const top = HINGE_Y + CUP.top - b;
  const bottom = SOLE_Y + SOLE.thickness + b;
  const cup = arc(CUP.radius + b, bottom - HINGE_Y, top - HINGE_Y, HINGE_Z, HINGE_Y);
  return [
    [FOOT.heelZ + 0.012, bottom],
    ...cup,
    [0.075, -0.068],
    [0.04, -0.06],
    [0.0, -0.056],
    [-0.03, -0.05],
    [FOOT.heelZ + 0.006, -0.042],
    [FOOT.heelZ + b, -0.052],
    [FOOT.heelZ + b, bottom + 0.012],
  ];
}

function toeOutline(): Point2[] {
  const b = 0.003;
  const bottom = SOLE_Y + SOLE.thickness * 0.7 - HINGE_Y + b;
  const back = arc(TOE_BACK - b, bottom, 0.03, 0, 0);
  const tip = FOOT.toeTipZ - HINGE_Z - b;
  return [
    ...back,
    [0.0, 0.028],
    [0.024, 0.02],
    [tip - 0.008, 0.009],
    [tip, -0.001],
    [tip - 0.004, bottom],
  ];
}

function collarBottom(angle: number): number {
  const back = (1 - Math.cos(angle)) / 2;
  return COLLAR.front + (COLLAR.back - COLLAR.front) * back;
}

function collarGeometry(): BufferGeometry {
  const collar = loft({
    rings: COLLAR_RINGS,
    rows: 4,
    columns: 48,
    wall: COLLAR.wall,
    bevel: COLLAR.bevel,
    bottom: collarBottom,
    top: (angle) => collarBottom(angle) + COLLAR.height,
  });
  collar.deleteAttribute('shellInner');
  return collar;
}

export function shoeGeometry(): BufferGeometry {
  const shoe = warped(extrudeAcross(shoeOutline(), SHOE_WIDTH, SHOE_BEVEL), shoePlan);
  const parts = [shoe.toNonIndexed(), collarGeometry().toNonIndexed()];
  shoe.dispose();
  return combined(parts);
}

function combined(parts: BufferGeometry[]): BufferGeometry {
  const result = mergeGeometries(parts);
  for (const part of parts) part.dispose();
  return result;
}

export function soleGeometry(): BufferGeometry {
  const front = HINGE_Z - CUP.radius - 0.002;
  const top = SOLE_Y + SOLE.thickness - SOLE.bevel;
  const bottom = SOLE_Y + SOLE.bevel;
  const heel = FOOT.heelZ + SOLE.bevel;
  return warpedAcross(
    [
      [heel + 0.006, bottom],
      [front - SOLE.bevel, bottom],
      [front - SOLE.bevel, top],
      [heel, top],
      [heel, bottom + 0.004],
    ],
    SOLE.width,
    SOLE.bevel,
    shoePlan,
  );
}

function warpedAcross(
  points: readonly Point2[],
  width: number,
  bevel: number,
  plan: Plan,
): BufferGeometry {
  return warped(extrudeAcross(points, width, bevel), plan);
}

export function toeGeometry(): BufferGeometry {
  return warpedAcross(toeOutline(), TOE_WIDTH, 0.003, toePlan);
}

export function toeSoleGeometry(): BufferGeometry {
  const bottom = SOLE_Y - HINGE_Y + SOLE.bevel;
  const top = bottom + SOLE.thickness * 0.7 - SOLE.bevel;
  const back = -Math.sqrt(TOE_BACK * TOE_BACK - bottom * bottom) + 0.004;
  const tip = FOOT.toeTipZ - HINGE_Z - SOLE.bevel;
  return warpedAcross(
    [
      [back, bottom],
      [tip - 0.006, bottom],
      [tip, top],
      [back, top],
    ],
    TOE_WIDTH + 0.004,
    SOLE.bevel,
    toePlan,
  );
}

function earOutline(): Point2[] {
  const points: Point2[] = [
    [HINGE_Z - EAR.reach, HINGE_Y - EAR.radius],
    [HINGE_Z - EAR.reach, HINGE_Y + EAR.radius + 0.004],
  ];
  for (let i = 0; i <= ARC_STEPS; i += 1) {
    const angle = Math.PI / 2 - (Math.PI * i) / ARC_STEPS;
    points.push([HINGE_Z + EAR.radius * Math.cos(angle), HINGE_Y + EAR.radius * Math.sin(angle)]);
  }
  return points;
}

export function hingeGeometry(): BufferGeometry {
  const pin = new CylinderGeometry(PIN.radius, PIN.radius, PIN.length, 20);
  pin.rotateZ(Math.PI / 2);
  pin.translate(0, HINGE_Y, HINGE_Z);
  pin.deleteAttribute('uv');
  const ears = [-1, 1].map((side) => {
    const ear = extrudeAcross(earOutline(), EAR.thickness, 0.001);
    ear.translate(side * (SHOE_WIDTH / 2 - EAR.thickness / 2 + 0.001), 0, 0);
    return ear;
  });
  const parts = [pin.toNonIndexed(), ...ears];
  pin.dispose();
  const merged = mergeGeometries(parts);
  for (const part of parts) part.dispose();
  return merged;
}
