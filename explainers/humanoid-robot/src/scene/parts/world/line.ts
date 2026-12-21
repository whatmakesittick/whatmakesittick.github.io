import { Group, InstancedMesh, Matrix4, SphereGeometry } from 'three';
import type { Point } from '../../../ids';
import { FIXTURE, UNFINISHED_LIFT_M } from '../../../model/layout';
import { PELVIS_HEIGHT_M } from '../../../model/skeleton';
import { materialOf, WORLD_GROUP } from '../context';
import type { PartContext } from '../context';
import {
  ARM_END,
  ARM_Y,
  SADDLE_FRONT,
  SPREADER_HALF,
  SPREADER_Y,
  STRAP_BOTTOM,
  STRAP_X,
} from './fixture';
import { frame, hoist } from './gantry';
import { BARE, OCCUPIED, RIGGED, STATIONS } from './hall';
import { block, emptyPaint, rod, SIDES, tinted, TONES } from './shapes';
import type { Paint } from './shapes';

const { postX, postWidth, hoistCentre, hoistSize } = FIXTURE;
const HANG = UNFINISHED_LIFT_M;
const PELVIS_Y = PELVIS_HEIGHT_M + HANG;
const SHOULDER_X = 0.225;
const WRIST_Y = 1.124;
const BAR = 0.014;

function rig(paint: Paint): void {
  const { steel, yellow, chain } = paint;
  hoist(paint, 0, false);
  const hook = SPREADER_Y + 0.045;
  const length = SPREADER_Y - STRAP_BOTTOM;
  const inner = postX - postWidth / 2;
  chain.push(rod([0, hoistCentre[1] - hoistSize[1] / 2, 0], [0, hook, 0], 0.008, 6));
  yellow.push(block([0.05, 0.055, 0.045], [0, hook, 0]));
  steel.push(rod([-SPREADER_HALF, SPREADER_Y, 0], [SPREADER_HALF, SPREADER_Y, 0], 0.012, 6));
  SIDES.forEach((s) => {
    yellow.push(block([0.035, length, 0.006], [s * STRAP_X, STRAP_BOTTOM + length / 2, 0]));
    steel.push(
      block([inner - ARM_END, 0.06, 0.05], [s * (inner + ARM_END) * 0.5, ARM_Y, 0]),
      rod([s * ARM_END, ARM_Y, 0], [s * ARM_END, ARM_Y, SADDLE_FRONT], BAR, 6),
    );
  });
  steel.push(rod([-ARM_END, ARM_Y, SADDLE_FRONT], [ARM_END, ARM_Y, SADDLE_FRONT], BAR, 6));
}

function figure({ steel, black }: Paint): void {
  const head = new SphereGeometry(0.076, 12, 8).scale(1, 1.4, 1.15).translate(0, 1.87, 0);
  black.push(head, block([0.26, 0.12, 0.15], [0, PELVIS_Y + 0.02, 0]));
  steel.push(rod([0, 1.72, 0], [0, 1.8, 0], 0.03, 7), block([0.34, 0.38, 0.17], [0, 1.47, 0]));
  SIDES.forEach((s) => {
    const [sx, hx] = [s * SHOULDER_X, s * 0.09];
    const elbow: Point = [sx * 1.04, 1.38, 0];
    const knee: Point = [hx, 0.757, 0];
    steel.push(
      rod([sx, 1.655, 0], elbow, 0.036, 7),
      rod(elbow, [sx, WRIST_Y, 0.02], 0.03, 7),
      rod([hx, PELVIS_Y - 0.04, 0], knee, 0.05, 7),
      rod(knee, [hx, 0.375, 0], 0.04, 7),
    );
    black.push(
      block([0.04, 0.1, 0.07], [sx, WRIST_Y - 0.05, 0.02]),
      block([0.095, 0.07, 0.24], [hx, HANG + 0.07, 0.04]),
    );
  });
}

const LAYERS: readonly [build: (paint: Paint) => void, stage: number][] = [
  [(paint) => frame(paint, 0, false), BARE],
  [rig, RIGGED],
  [figure, OCCUPIED],
];

export function buildLine(context: PartContext): Group {
  const group = new Group();
  const material = materialOf(context, WORLD_GROUP, {
    ...TONES.steel,
    color: '#ffffff',
    vertexColors: true,
  });
  const place = new Matrix4();
  LAYERS.forEach(([build, least]) => {
    const paint = emptyPaint();
    build(paint);
    const stations = STATIONS.filter(({ stage }) => stage >= least);
    const mesh = new InstancedMesh(context.tracker.track(tinted(paint)), material, stations.length);
    stations.forEach(({ x, z }, i) => mesh.setMatrixAt(i, place.makeTranslation(x, 0, z)));
    group.add(mesh);
  });
  return group;
}
