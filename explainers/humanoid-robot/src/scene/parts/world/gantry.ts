import { Shape, Vector2 } from 'three';
import type { BufferGeometry } from 'three';
import { extrudeProfileAlongX } from '@core/scene/geometry/extrude';
import type { Point } from '../../../ids';
import { FIXTURE } from '../../../model/layout';
import { block, rod, SIDES } from './shapes';
import type { Paint } from './shapes';

const { postX, postHeight, postWidth, hoistCentre, plateWidth, plateDepth, plateThickness } =
  FIXTURE;

const BEAM_HEIGHT = 0.1;
const BEAM_FLANGE = 0.09;
const BEAM_SKIN = 0.012;
const BEAM_TOP = postHeight + BEAM_HEIGHT;
export const BEAM_Y = BEAM_TOP - BEAM_HEIGHT / 2;
export const BEAM_SPAN = postX + 0.14;
const FLANGE = 0.22;
const FLANGE_THICKNESS = 0.014;
const BOLT_INSET = 0.08;
const GUSSET = 0.07;
const GUSSET_THICKNESS = 0.008;
const CAP = 0.14;
const CAP_THICKNESS = 0.012;
const STRIPE_WIDTH = 0.035;
const STRIPE_HEIGHT = 0.003;
const STRIPE_INSET = 0.03;
const HOIST: Point = [0.15, 0.2, 0.19];
const GEAR: Point = [0.055, 0.17, 0.17];
const MOTOR_RADIUS = 0.072;
const MOTOR_LENGTH = 0.065;
const FINS = 5;

function profile(points: readonly (readonly [number, number])[]): Shape {
  return new Shape(points.map(([a, b]) => new Vector2(a, b)));
}

export function iBeam(z: number): BufferGeometry {
  const [h, f, w, s] = [BEAM_HEIGHT / 2, BEAM_FLANGE / 2, 0.012 / 2, BEAM_SKIN];
  const right = [
    [f, -h],
    [f, s - h],
    [w, s - h],
    [w, h - s],
    [f, h - s],
    [f, h],
  ] as const;
  const left = right.map(([a, b]) => [-a, b] as const).reverse();
  const outline = [left[5], ...right, ...left.slice(0, 5)];
  return extrudeProfileAlongX(profile(outline), -BEAM_SPAN, BEAM_SPAN).translate(
    0,
    postHeight + h,
    z,
  );
}

export function post({ steel, chain }: Paint, x: number, z: number, fine: boolean): void {
  const top = plateThickness + FLANGE_THICKNESS;
  steel.push(
    block(
      [postWidth, postHeight - top, postWidth],
      [x, (postHeight + top) / 2, z],
      fine ? 0.008 : 0,
    ),
    block([FLANGE, FLANGE_THICKNESS, FLANGE], [x, plateThickness + FLANGE_THICKNESS / 2, z]),
    block([CAP, CAP_THICKNESS, CAP], [x, postHeight - CAP_THICKNESS / 2, z]),
  );
  if (!fine) return;
  const gusset = extrudeProfileAlongX(
    profile([
      [0, 0],
      [GUSSET, 0],
      [0, GUSSET],
    ]),
    -GUSSET_THICKNESS / 2,
    GUSSET_THICKNESS / 2,
  ).translate(0, 0, postWidth / 2);
  for (let i = 0; i < 4; i += 1) {
    steel.push(
      gusset
        .clone()
        .rotateY((i * Math.PI) / 2)
        .translate(x, top, z),
    );
  }
  SIDES.forEach((a) =>
    SIDES.forEach((b) => {
      const [bx, bz] = [x + a * BOLT_INSET, z + b * BOLT_INSET];
      chain.push(rod([bx, top, bz], [bx, top + 0.008, bz], 0.009, 6));
    }),
  );
}

export function plate({ black, yellow }: Paint, z: number, fine: boolean): void {
  black.push(
    block([plateWidth, plateThickness, plateDepth], [0, plateThickness / 2, z], fine ? 0.004 : 0),
  );
  const top = plateThickness + STRIPE_HEIGHT / 2;
  const [w, d] = [plateWidth / 2 - STRIPE_INSET, plateDepth / 2 - STRIPE_INSET];
  SIDES.forEach((s) =>
    yellow.push(block([2 * w, STRIPE_HEIGHT, STRIPE_WIDTH], [0, top, z + s * d])),
  );
  SIDES.forEach((s) => yellow.push(block([STRIPE_WIDTH, STRIPE_HEIGHT, 2 * d], [s * w, top, z])));
}

export function hoist({ steel, orange, black, chain }: Paint, z: number, fine: boolean): void {
  const y = hoistCentre[1];
  const side = HOIST[0] / 2;
  const shaft = y + 0.01;
  const finX = side + MOTOR_LENGTH;
  orange.push(
    block(HOIST, [0, y, z], fine ? 0.02 : 0),
    rod([side, shaft, z], [finX, shaft, z], MOTOR_RADIUS, fine ? 24 : 10),
    block(GEAR, [-side - GEAR[0] / 2, y, z], fine ? 0.015 : 0),
  );
  if (!fine) return;
  for (let i = 0; i < FINS; i += 1) {
    const at = finX + 0.004 + i * 0.006;
    black.push(rod([at, shaft, z], [at + 0.003, shaft, z], MOTOR_RADIUS * 0.92, 20));
  }
  const hanger = y + HOIST[1] / 2;
  const wheelY = postHeight + BEAM_SKIN + 0.014;
  SIDES.forEach((s) => {
    steel.push(
      block(
        [0.12, BEAM_TOP - hanger, 0.01],
        [0, (BEAM_TOP + hanger) / 2, z + s * (BEAM_FLANGE / 2 + 0.008)],
        0.003,
      ),
    );
    [-0.035, 0.035].forEach((x) =>
      chain.push(rod([x, wheelY, z + s * 0.024], [x, wheelY, z + s * 0.036], 0.014, 14)),
    );
  });
}

export function frame(paint: Paint, z: number, fine: boolean): void {
  SIDES.forEach((s) => post(paint, s * postX, z, fine));
  paint.steel.push(iBeam(z));
  plate(paint, z, fine);
}
