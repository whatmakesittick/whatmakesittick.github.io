import { CylinderGeometry, Shape, Vector2 } from 'three';
import type { BufferGeometry } from 'three';
import { extrudeProfileAlongX } from '@core/scene/geometry/extrude';
import { FIXTURE } from '../../../model/layout';
import { block, rod } from './shapes';

export interface Paint {
  readonly steel: BufferGeometry[];
  readonly orange: BufferGeometry[];
  readonly black: BufferGeometry[];
  readonly yellow: BufferGeometry[];
  readonly chain: BufferGeometry[];
}

export function emptyPaint(): Paint {
  return { steel: [], orange: [], black: [], yellow: [], chain: [] };
}

const { postX, postHeight, postWidth, hoistCentre, plateWidth, plateDepth, plateThickness } =
  FIXTURE;

export const BEAM = { height: 0.1, flange: 0.09, web: 0.012, skin: 0.012, overhang: 0.14 } as const;
export const BEAM_TOP = postHeight + BEAM.height;
const FLANGE = { size: 0.22, thickness: 0.014, bolt: 0.009, inset: 0.08 } as const;
const GUSSET = { leg: 0.07, thickness: 0.008 } as const;
const CAP = { size: 0.14, thickness: 0.012 } as const;
const STRIPE = { width: 0.035, height: 0.003, inset: 0.03 } as const;
const HOIST = {
  body: [0.15, 0.2, 0.19],
  motorRadius: 0.072,
  motorLength: 0.065,
  gear: [0.055, 0.17, 0.17],
  fins: 5,
} as const;

function iBeam(): BufferGeometry {
  const { height, flange, web, skin, overhang } = BEAM;
  const [h, f, w] = [height / 2, flange / 2, web / 2];
  const outline: [number, number][] = [
    [-f, -h],
    [f, -h],
    [f, -h + skin],
    [w, -h + skin],
    [w, h - skin],
    [f, h - skin],
    [f, h],
    [-f, h],
    [-f, h - skin],
    [-w, h - skin],
    [-w, -h + skin],
    [-f, -h + skin],
  ];
  const shape = new Shape(outline.map(([a, b]) => new Vector2(a, b)));
  const span = postX + overhang;
  const geometry = extrudeProfileAlongX(shape, -span, span);
  geometry.translate(0, postHeight + h, 0);
  return geometry;
}

function gusset(x: number, z: number, turn: number): BufferGeometry {
  const shape = new Shape();
  shape.moveTo(0, 0);
  shape.lineTo(GUSSET.leg, 0);
  shape.lineTo(0, GUSSET.leg);
  shape.closePath();
  const geometry = extrudeProfileAlongX(shape, -GUSSET.thickness / 2, GUSSET.thickness / 2);
  geometry.translate(0, 0, postWidth / 2);
  geometry.rotateY(turn);
  geometry.translate(x, plateThickness + FLANGE.thickness, z);
  return geometry;
}

function bolt(x: number, y: number, z: number): BufferGeometry {
  const head = new CylinderGeometry(FLANGE.bolt, FLANGE.bolt, 0.008, 6);
  head.translate(x, y + 0.004, z);
  return head;
}

export function post(paint: Paint, x: number, z: number, fine: boolean): void {
  const base = plateThickness;
  const top = base + FLANGE.thickness;
  paint.steel.push(
    block(
      [postWidth, postHeight - top, postWidth],
      [x, (postHeight + top) / 2, z],
      fine ? 0.008 : 0,
    ),
    block([FLANGE.size, FLANGE.thickness, FLANGE.size], [x, base + FLANGE.thickness / 2, z], 0),
    block([CAP.size, CAP.thickness, CAP.size], [x, postHeight - CAP.thickness / 2, z], 0),
  );
  if (!fine) return;
  paint.steel.push(...[0, 1, 2, 3].map((i) => gusset(x, z, (i * Math.PI) / 2)));
  [-1, 1].forEach((a) =>
    [-1, 1].forEach((b) => paint.chain.push(bolt(x + a * FLANGE.inset, top, z + b * FLANGE.inset))),
  );
}

export function plate(paint: Paint, z: number, fine: boolean): void {
  const y = plateThickness / 2;
  paint.black.push(block([plateWidth, plateThickness, plateDepth], [0, y, z], fine ? 0.004 : 0));
  const top = plateThickness + STRIPE.height / 2;
  const [w, d] = [plateWidth / 2 - STRIPE.inset, plateDepth / 2 - STRIPE.inset];
  paint.yellow.push(
    block([2 * w, STRIPE.height, STRIPE.width], [0, top, z - d], 0),
    block([2 * w, STRIPE.height, STRIPE.width], [0, top, z + d], 0),
    block([STRIPE.width, STRIPE.height, 2 * d], [-w, top, z], 0),
    block([STRIPE.width, STRIPE.height, 2 * d], [w, top, z], 0),
  );
}

export function hoist(paint: Paint, z: number, fine: boolean): void {
  const [, y] = hoistCentre;
  const [bx, by, bz] = HOIST.body;
  const side = bx / 2;
  const motor = rod(
    [side, y + 0.01, z],
    [side + HOIST.motorLength, y + 0.01, z],
    HOIST.motorRadius,
    fine ? 24 : 10,
  );
  paint.orange.push(
    block([bx, by, bz], [0, y, z], fine ? 0.02 : 0),
    motor,
    block(
      [HOIST.gear[0], HOIST.gear[1], HOIST.gear[2]],
      [-side - HOIST.gear[0] / 2, y, z],
      fine ? 0.015 : 0,
    ),
  );
  if (!fine) return;
  const finX = side + HOIST.motorLength;
  for (let i = 0; i < HOIST.fins; i += 1) {
    const at = finX + 0.004 + i * 0.006;
    paint.black.push(
      rod([at, y + 0.01, z], [at + 0.003, y + 0.01, z], HOIST.motorRadius * 0.92, 20),
    );
  }
  const hangerBottom = y + by / 2;
  const plateY = (BEAM_TOP + hangerBottom) / 2;
  const plateZ = BEAM.flange / 2 + 0.008;
  const wheelY = postHeight + BEAM.skin + 0.014;
  [-1, 1].forEach((s) => {
    paint.steel.push(
      block([0.12, BEAM_TOP - hangerBottom, 0.01], [0, plateY, z + s * plateZ], 0.003),
    );
    [-0.035, 0.035].forEach((wx) =>
      paint.chain.push(rod([wx, wheelY, z + s * 0.024], [wx, wheelY, z + s * 0.036], 0.014, 14)),
    );
  });
}

export function crossbar(paint: Paint, z: number): void {
  const beam = iBeam();
  beam.translate(0, 0, z);
  paint.steel.push(beam);
}

export function gantry(z: number, fine: boolean, paint: Paint = emptyPaint()): Paint {
  [-postX, postX].forEach((x) => post(paint, x, z, fine));
  crossbar(paint, z);
  hoist(paint, z, fine);
  plate(paint, z, fine);
  return paint;
}
