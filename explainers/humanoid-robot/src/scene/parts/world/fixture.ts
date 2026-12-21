import { CatmullRomCurve3, Group, Object3D, TubeGeometry, Vector3 } from 'three';
import type { Point } from '../../../ids';
import { FIXTURE } from '../../../model/layout';
import { materialOf } from '../context';
import type { PartContext } from '../context';
import { BEAM_SPAN, BEAM_Y, hoist, iBeam, plate, post } from './gantry';
import { block, emptyPaint, paintMeshes, ring, rod, SIDES } from './shapes';
import type { Paint, Tone } from './shapes';
import { createXray, tagZone, ZONE } from './xray';
import type { Segment, Xray, Zone } from './xray';

const { postX, postZ, postWidth, postHeight, hoistCentre, hoistSize, cradleTopY } = FIXTURE;
const FRAME_TOP = 1.702;
const LUG_HEIGHT = 0.03;
const LUG_RING = 0.012;
const LUG_CLAMP = 0.02;
const HOOK_HEIGHT = 0.055;
const LINK_RADIUS = 0.009;
const CLAMP_WIDTH = 0.04;
const CLAMP_PAD = 0.012;
const SEAT_PAD = 0.02;
const PENDANT_BOTTOM = 1.32;
const PENDANT_BOX: Point = [0.06, 0.15, 0.05];
const LABEL_LIFT = 0.02;
export const SPREADER_Y = 2.035;
export const SPREADER_HALF = 0.15;
export const STRAP_X = 0.115;
export const STRAP_BOTTOM = FRAME_TOP + LUG_HEIGHT + LUG_RING + LUG_CLAMP;
export const ARM_Y = cradleTopY - 0.035;
export const ARM_END = 0.215;
export const SADDLE_FRONT = 0.2;

function rigging({ steel, yellow, black, chain }: Paint): void {
  const hookY = SPREADER_Y + 0.045;
  const top = hoistCentre[1] - hoistSize[1] / 2;
  for (let y = top - LINK_RADIUS, i = 0; y > hookY + HOOK_HEIGHT / 2; y -= 0.013, i += 1) {
    chain.push(ring([0, y, postZ], LINK_RADIUS, 0.0025, [0, (i % 2) * (Math.PI / 2), 0]));
  }
  yellow.push(block([0.05, HOOK_HEIGHT, 0.045], [0, hookY, postZ], 0.01));
  steel.push(
    ring([0, SPREADER_Y + 0.012, postZ], 0.014, 0.004),
    rod([-SPREADER_HALF, SPREADER_Y, postZ], [SPREADER_HALF, SPREADER_Y, postZ], 0.011),
  );
  const length = SPREADER_Y - STRAP_BOTTOM;
  const eye = FRAME_TOP + LUG_HEIGHT;
  SIDES.forEach((s) => {
    const x = s * STRAP_X;
    yellow.push(block([0.035, length, 0.004], [x, STRAP_BOTTOM + length / 2, postZ], 0.0015));
    steel.push(
      block([0.035, LUG_HEIGHT, 0.012], [x, FRAME_TOP + LUG_HEIGHT / 2, postZ], 0.003),
      ring([x, eye, postZ], LUG_RING, 0.003, [0, Math.PI / 2, 0]),
    );
    black.push(block([0.042, LUG_CLAMP, 0.016], [x, eye + LUG_RING + LUG_CLAMP / 2, postZ], 0.004));
    steel.push(ring([x, SPREADER_Y, postZ], 0.016, 0.004));
  });
}

function cradleArm({ steel, yellow, black }: Paint, s: number): void {
  const length = postX - postWidth / 2 - ARM_END;
  const x = s * (ARM_END - 0.02);
  const grip: Point = [x, ARM_Y + 0.1, postZ + 0.06];
  steel.push(
    block([0.13, 0.1, 0.13], [s * postX, ARM_Y, postZ], 0.006),
    block([length, 0.06, 0.05], [s * (ARM_END + length / 2), ARM_Y, postZ], 0.005),
    block([CLAMP_WIDTH, 0.1, 0.12], [s * (ARM_END - CLAMP_WIDTH / 2), ARM_Y, postZ], 0.005),
  );
  black.push(
    block(
      [CLAMP_PAD, 0.08, 0.1],
      [s * (ARM_END - CLAMP_WIDTH - CLAMP_PAD / 2), ARM_Y, postZ],
      0.004,
    ),
  );
  steel.push(rod([x, ARM_Y + 0.05, postZ - 0.02], grip, 0.006, 8));
  yellow.push(rod(grip, [x, grip[1] + 0.012, grip[2] + 0.045], 0.011, 10));
}

function saddle({ steel, black }: Paint): void {
  const z = postZ + SADDLE_FRONT;
  const y = ARM_Y;
  const back = postZ + 0.06;
  const curve = new CatmullRomCurve3([
    new Vector3(-ARM_END, y, back),
    new Vector3(-ARM_END + 0.01, y, z - 0.04),
    new Vector3(-0.13, y - 0.01, z),
    new Vector3(0, y - 0.015, z + 0.005),
    new Vector3(0.13, y - 0.01, z),
    new Vector3(ARM_END - 0.01, y, z - 0.04),
    new Vector3(ARM_END, y, back),
  ]);
  const front = curve.getPoint(0.5);
  const seat = cradleTopY - SEAT_PAD;
  steel.push(
    new TubeGeometry(curve, 40, 0.014, 10, false),
    rod([0, front.y, front.z], [0, seat, postZ + 0.02], 0.012, 10),
  );
  black.push(block([0.06, SEAT_PAD, 0.11], [0, seat + SEAT_PAD / 2, postZ], 0.008));
}

function pendant({ steel, yellow, black }: Paint): void {
  const x = postX + 0.1;
  const face = postZ + PENDANT_BOX[2] / 2;
  steel.push(block([0.03, 0.03, 0.06], [x, BEAM_Y, postZ], 0.003));
  black.push(rod([x, BEAM_Y, postZ], [x, PENDANT_BOTTOM + PENDANT_BOX[1] / 2, postZ], 0.005, 6));
  yellow.push(block(PENDANT_BOX, [x, PENDANT_BOTTOM, postZ], 0.01));
  [0.04, 0, -0.04].forEach((dy, i) => {
    const y = PENDANT_BOTTOM + dy;
    black.push(rod([x, y, face], [x, y, face + 0.006], i ? 0.009 : 0.011, 12));
  });
}

function axis(x: number, y: number, toX: number, toY: number): Segment {
  return [
    [x, y, postZ],
    [toX, toY, postZ],
  ];
}

const REACH = [
  ...SIDES.map((s) => ({
    axes: [axis(s * postX, 0, s * postX, postHeight), axis(s * postX, ARM_Y, s * ARM_END, ARM_Y)],
    blocks: true,
  })),
  { axes: [axis(-BEAM_SPAN, BEAM_Y, BEAM_SPAN, BEAM_Y)], blocks: false },
];

function zoned(paint: Paint, zone: Zone, build: (part: Paint) => void): void {
  const part = emptyPaint();
  build(part);
  (Object.keys(part) as Tone[]).forEach((tone) =>
    paint[tone].push(...part[tone].map((one) => tagZone(one, zone))),
  );
}

export interface FixtureBuild {
  readonly group: Group;
  readonly label: Object3D;
  readonly xray: Xray;
}

export function buildFixture(context: PartContext): FixtureBuild {
  const paint = emptyPaint();
  SIDES.forEach((s, zone) =>
    zoned(paint, zone as Zone, (part) => {
      post(part, s * postX, postZ, true);
      cradleArm(part, s);
      if (s > 0) pendant(part);
    }),
  );
  zoned(paint, ZONE.crossbar, (part) => part.steel.push(iBeam(postZ)));
  zoned(paint, ZONE.none, (part) => {
    saddle(part);
    hoist(part, postZ, true);
    plate(part, postZ, true);
    rigging(part);
  });
  const xray = createXray(REACH);
  const group = new Group();
  const meshes = paintMeshes(context, paint, (finish) =>
    xray.patch(materialOf(context, 'fixture', finish)),
  );
  meshes.forEach((mesh) => {
    mesh.onBeforeRender = (_renderer, _scene, camera) => xray.follow(camera);
  });
  const label = new Object3D();
  const [hx, hy, hz] = hoistCentre;
  label.position.set(hx, hy, hz + hoistSize[2] / 2 + LABEL_LIFT);
  group.add(...meshes, label);
  return { group, label, xray };
}
