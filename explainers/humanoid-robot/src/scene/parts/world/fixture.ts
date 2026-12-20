import { CatmullRomCurve3, Group, Object3D, TubeGeometry, Vector3 } from 'three';
import type { MaterialFinish } from '@core/scene/materials';
import type { Point } from '../../../ids';
import { FIXTURE } from '../../../model/layout';
import { FINISH } from '../../finishes';
import { materialOf, meshOf } from '../context';
import type { PartContext } from '../context';
import { BEAM, BEAM_TOP, crossbar, emptyPaint, hoist, plate, post } from './gantry';
import type { Paint } from './gantry';
import { block, merged, ring, rod } from './shapes';
import { FixtureXray, tagZone, ZONE } from './xray';
import type { Segment, Zone, ZoneReach } from './xray';

const { postX, postZ, postWidth, postHeight, hoistCentre, hoistSize, cradleTopY } = FIXTURE;
const HOOK = { top: hoistCentre[1] - hoistSize[1] / 2, block: [0.05, 0.055, 0.045] } as const;
const FRAME_TOP = 1.702;
const LUG = { width: 0.035, height: 0.03, thickness: 0.012, ring: 0.012, clamp: 0.02 } as const;
export const SPREADER = { y: 2.035, half: 0.15, radius: 0.011 } as const;
export const STRAP = {
  x: 0.115,
  bottom: FRAME_TOP + LUG.height + LUG.ring + LUG.clamp,
  width: 0.035,
  thickness: 0.004,
} as const;
export const ARM = { y: cradleTopY - 0.035, size: [0.05, 0.06] as const, end: 0.215 } as const;
const CLAMP = { size: [0.04, 0.1, 0.12] as const, pad: 0.012 } as const;
export const SADDLE = { front: 0.2, radius: 0.014, pad: [0.06, 0.02, 0.11] as const } as const;
const PENDANT = { x: postX + 0.1, bottom: 1.32, box: [0.06, 0.15, 0.05] as const } as const;
const LINK = { radius: 0.009, tube: 0.0025, pitch: 0.013 } as const;
const LABEL_LIFT = 0.02;

function chainRun(paint: Paint, x: number, top: number, bottom: number, z: number): void {
  for (let y = top - LINK.radius, i = 0; y > bottom; y -= LINK.pitch, i += 1) {
    paint.chain.push(ring([x, y, z], LINK.radius, LINK.tube, [0, (i % 2) * (Math.PI / 2), 0]));
  }
}

function rigging(paint: Paint): void {
  const hookY = SPREADER.y + 0.045;
  chainRun(paint, 0, HOOK.top, hookY + HOOK.block[1] / 2, postZ);
  paint.yellow.push(block([...HOOK.block], [0, hookY, postZ], 0.01));
  paint.steel.push(
    ring([0, SPREADER.y + 0.012, postZ], 0.014, 0.004),
    rod([-SPREADER.half, SPREADER.y, postZ], [SPREADER.half, SPREADER.y, postZ], SPREADER.radius),
  );
  [-1, 1].forEach((s) => {
    const x = s * STRAP.x;
    const length = SPREADER.y - STRAP.bottom;
    paint.yellow.push(
      block([STRAP.width, length, STRAP.thickness], [x, STRAP.bottom + length / 2, postZ], 0.0015),
    );
    lug(paint, x);
    paint.steel.push(ring([x, SPREADER.y, postZ], 0.016, 0.004));
  });
}

function lug(paint: Paint, x: number): void {
  const eye = FRAME_TOP + LUG.height;
  paint.steel.push(
    block([LUG.width, LUG.height, LUG.thickness], [x, FRAME_TOP + LUG.height / 2, postZ], 0.003),
    ring([x, eye, postZ], LUG.ring, 0.003, [0, Math.PI / 2, 0]),
  );
  const clamp = eye + LUG.ring + LUG.clamp / 2;
  paint.black.push(block([0.042, LUG.clamp, 0.016], [x, clamp, postZ], 0.004));
}

function saddleCurve(): CatmullRomCurve3 {
  const z = postZ + SADDLE.front;
  const y = ARM.y;
  const points = [
    [-ARM.end, y, postZ + 0.06],
    [-ARM.end + 0.01, y, z - 0.04],
    [-0.13, y - 0.01, z],
    [0, y - 0.015, z + 0.005],
    [0.13, y - 0.01, z],
    [ARM.end - 0.01, y, z - 0.04],
    [ARM.end, y, postZ + 0.06],
  ];
  return new CatmullRomCurve3(points.map(([a, b, c]) => new Vector3(a, b, c)));
}

function cradleArm(paint: Paint, s: number): void {
  const length = postX - postWidth / 2 - ARM.end;
  paint.steel.push(
    block([0.13, 0.1, 0.13], [s * postX, ARM.y, postZ], 0.006),
    block([length, ARM.size[1], ARM.size[0]], [s * (ARM.end + length / 2), ARM.y, postZ], 0.005),
    block([...CLAMP.size], [s * (ARM.end - CLAMP.size[0] / 2), ARM.y, postZ], 0.005),
  );
  const padX = s * (ARM.end - CLAMP.size[0] - CLAMP.pad / 2);
  paint.black.push(block([CLAMP.pad, 0.08, 0.1], [padX, ARM.y, postZ], 0.004));
  const pivot: Point = [s * (ARM.end - 0.02), ARM.y + 0.05, postZ - 0.02];
  const grip: Point = [s * (ARM.end - 0.02), ARM.y + 0.1, postZ + 0.06];
  paint.steel.push(rod(pivot, grip, 0.006, 8));
  paint.yellow.push(rod(grip, [grip[0], grip[1] + 0.012, grip[2] + 0.045], 0.011, 10));
}

function saddle(paint: Paint): void {
  const curve = saddleCurve();
  paint.steel.push(new TubeGeometry(curve, 40, SADDLE.radius, 10, false));
  const front = curve.getPoint(0.5);
  const seat = cradleTopY - SADDLE.pad[1];
  paint.steel.push(rod([0, front.y, front.z], [0, seat, postZ + 0.02], 0.012, 10));
  paint.black.push(block([...SADDLE.pad], [0, seat + SADDLE.pad[1] / 2, postZ], 0.008));
}

function pendant(paint: Paint): void {
  const { x, bottom, box } = PENDANT;
  const top = BEAM_TOP - BEAM.height / 2;
  paint.steel.push(block([0.03, 0.03, 0.06], [x, top, postZ], 0.003));
  paint.black.push(rod([x, top, postZ], [x, bottom + box[1] / 2, postZ], 0.005, 6));
  paint.yellow.push(block([...box], [x, bottom, postZ], 0.01));
  [0.04, 0, -0.04].forEach((dy, i) =>
    paint.black.push(
      rod(
        [x, bottom + dy, postZ + box[2] / 2],
        [x, bottom + dy, postZ + box[2] / 2 + 0.006],
        i === 0 ? 0.011 : 0.009,
        12,
      ),
    ),
  );
}

const FINISH_OF: Readonly<Record<keyof Paint, MaterialFinish>> = {
  steel: FINISH.fixtureSteel,
  orange: FINISH.hoistOrange,
  black: FINISH.satinBlack,
  yellow: FINISH.safetyYellow,
  chain: FINISH.darkSteel,
};
const PAINTS = Object.keys(FINISH_OF) as (keyof Paint)[];
const ARM_AXIS = (s: number): Segment => [
  [s * postX, ARM.y, postZ],
  [s * ARM.end, ARM.y, postZ],
];
const POST_AXIS = (s: number): Segment => [
  [s * postX, 0, postZ],
  [s * postX, postHeight, postZ],
];
const SPAN = postX + BEAM.overhang;
const BEAM_AXIS: Segment = [
  [-SPAN, BEAM_TOP - BEAM.height / 2, postZ],
  [SPAN, BEAM_TOP - BEAM.height / 2, postZ],
];
const REACH: ZoneReach = {
  [ZONE.right]: { axes: [POST_AXIS(-1), ARM_AXIS(-1)], blocks: true },
  [ZONE.left]: { axes: [POST_AXIS(1), ARM_AXIS(1)], blocks: true },
  [ZONE.crossbar]: { axes: [BEAM_AXIS], blocks: false },
};

function zoned(paint: Paint, zone: Zone, build: () => void): void {
  const before = PAINTS.map((name) => paint[name].length);
  build();
  PAINTS.forEach((name, i) => paint[name].slice(before[i]).forEach((part) => tagZone(part, zone)));
}

function fixturePaint(): Paint {
  const paint = emptyPaint();
  zoned(paint, ZONE.right, () => {
    post(paint, -postX, postZ, true);
    cradleArm(paint, -1);
  });
  zoned(paint, ZONE.left, () => {
    post(paint, postX, postZ, true);
    cradleArm(paint, 1);
    pendant(paint);
  });
  zoned(paint, ZONE.crossbar, () => crossbar(paint, postZ));
  zoned(paint, ZONE.none, () => {
    saddle(paint);
    hoist(paint, postZ, true);
    plate(paint, postZ, true);
    rigging(paint);
  });
  return paint;
}

export interface FixtureBuild {
  readonly group: Group;
  readonly label: Object3D;
  readonly xray: FixtureXray;
}

export function buildFixture(context: PartContext): FixtureBuild {
  const paint = fixturePaint();
  const xray = new FixtureXray(REACH);
  const group = new Group();
  PAINTS.forEach((name) => {
    const material = xray.patch(materialOf(context, 'fixture', FINISH_OF[name]));
    const mesh = meshOf(context, merged(paint[name]), material);
    mesh.name = `fixture-${name}`;
    mesh.onBeforeRender = (_renderer, _scene, camera) => xray.follow(camera);
    group.add(mesh);
  });
  const label = new Object3D();
  const [hx, hy, hz] = hoistCentre;
  label.position.set(hx, hy, hz + hoistSize[2] / 2 + LABEL_LIFT);
  group.add(label);
  return { group, label, xray };
}
