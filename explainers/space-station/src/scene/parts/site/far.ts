import { Matrix4 } from 'three';
import type { Group } from 'three';
import { Rig } from '../../geometry/repair/rig';
import { block } from '../../geometry/repair/softBox';
import { drum, rod, spot } from '../../geometry/repair/solids';
import type { Point3 } from '../../geometry/repair/solids';
import type { ArmJoints } from '../repair/arm';
import { BAY, JUMPER_BOX } from '../repair/bay/places';
import { ARM_BOOM, BOOM_THICKNESS, PUMP } from '../repair/dimensions';
import { buildBatch, createBatch } from '../repair/looks';
import type { Parts, RepairKit } from '../repair/looks';
import { TONE, WARMTH } from '../repair/tones';

const BONE = {
  bay: 0,
  old: 1,
  spare: 2,
  upper: 3,
  fore: 4,
  hand: 5,
  base: 6,
  rider: 7,
  helper: 8,
} as const;
const BONES = 9;
const QUARTER = Math.PI / 2;
const RADIUS = BOOM_THICKNESS / 2;
const NOWHERE = new Matrix4().makeScale(0, 0, 0);

export interface FarView {
  readonly old: Matrix4;
  readonly spare: Matrix4;
  readonly arm: ArmJoints;
  readonly rider?: Matrix4;
  readonly helper?: Matrix4;
}

export interface FarSite {
  readonly group: Group;
  show(view: FarView): void;
}

function addBay(parts: Parts): void {
  const { left, right, front, railZ, postX } = BAY;
  const length = right - left;
  const middle = (left + right) / 2;
  [-railZ, railZ].forEach((z) =>
    parts.add('metal', block(length, 0.1, 0.17), TONE.aluminium, spot([middle, front - 0.05, z])),
  );
  [-postX, postX, right - 0.1].forEach((x) =>
    parts.add('metal', block(0.12, 0.1, 1.6), TONE.aluminium, spot([x, front - 0.06, 0])),
  );
  parts.add('paint', block(length, 0.05, 2.4), '#8b929b', spot([middle, BAY.back, 0]));
  const boxes: readonly (readonly [Point3, Point3])[] = [
    [
      [-1.3, 0.6, 0],
      [0.46, 0.2, 1.42],
    ],
    [
      [-0.55, 0.62, -1.14],
      [0.78, 0.34, 0.42],
    ],
    [
      [0.38, 0.66, -1.13],
      [0.62, 0.26, 0.4],
    ],
    [
      [1.5, 0.6, 1.12],
      [0.42, 0.2, 0.34],
    ],
    [JUMPER_BOX, [0.7, 0.4, 0.5]],
  ];
  boxes.forEach(([at, size]) => parts.add('paint', block(...size), TONE.ivory, spot(at)));
}

function addModule(parts: Parts): void {
  const { length, height, width, panel } = PUMP;
  parts.add('paint', block(length - 0.2, height, width), TONE.ivory, spot([-0.1, height / 2, 0]));
  parts.add(
    'metal',
    block(0.16, panel.top, width),
    TONE.aluminium,
    spot([panel.x, panel.top / 2, 0]),
  );
}

function addBoom(parts: Parts): void {
  parts.add('paint', rod([0, 0, 0], [0, ARM_BOOM, 0], RADIUS, 10), TONE.armCloth);
  parts.add('paint', rod([-0.24, 0, 0], [0.34, 0, 0], RADIUS * 1.1, 10), TONE.armCloth);
}

function addWalker(parts: Parts): void {
  parts.add('paint', block(0.5, 0.62, 0.32, 0.08), TONE.suit, spot([0, 1.24, 0.02]));
  parts.add('paint', block(0.52, 0.8, 0.26, 0.05), TONE.hardSuit, spot([0, 1.32, -0.28]));
  parts.add('paint', drum(0.17, 0.32, 10, 0.4), TONE.hardSuit, spot([0, 1.54, 0.04]));
  parts.add('metal', block(0.22, 0.2, 0.04, 0.02), TONE.brass, spot([0, 1.7, 0.21]));
  [-1, 1].forEach((side) => {
    parts.add('paint', rod([side * 0.12, 0.05, -0.02], [side * 0.11, 0.98, 0], 0.11, 8), TONE.suit);
    parts.add('paint', rod([side * 0.24, 1.4, 0], [side * 0.3, 1.12, 0.42], 0.08, 8), TONE.suit);
  });
}

export function createFarSite(kit: RepairKit): FarSite {
  const rig = new Rig({ bones: BONES, limbs: 0, curves: 0 });
  const parts = createBatch(rig).warm(WARMTH.structure).on(BONE.bay);
  addBay(parts);
  parts.warm(WARMTH.cover);
  addModule(parts.on(BONE.old));
  addModule(parts.on(BONE.spare));
  parts.warm(WARMTH.arm);
  addBoom(parts.on(BONE.upper));
  addBoom(parts.on(BONE.fore));
  parts
    .on(BONE.hand)
    .add('paint', rod([0, -1.8, -0.31], [0, -0.5, -0.31], RADIUS, 10), TONE.armCloth);
  parts
    .on(BONE.base)
    .add('paint', drum(RADIUS * 1.2, 1.1, 10), TONE.armCloth, spot([0, 0, 0], 0, 0, -QUARTER))
    .add('paint', rod([1, 0, 0], [1.1, 0.6, 0.67], RADIUS * 1.1, 10), TONE.armCloth);
  parts.warm(WARMTH.suit);
  addWalker(parts.on(BONE.rider));
  addWalker(parts.on(BONE.helper));
  const group = buildBatch(kit, parts, 'site-far', { group: 'truss', rig });
  rig.setBone(BONE.bay, new Matrix4());
  return {
    group,
    show({ old, spare, arm, rider = NOWHERE, helper = NOWHERE }) {
      rig.setBone(BONE.old, old);
      rig.setBone(BONE.spare, spare);
      rig.setBone(BONE.upper, arm.upper);
      rig.setBone(BONE.fore, arm.fore);
      rig.setBone(BONE.hand, arm.hand);
      rig.setBone(BONE.base, arm.base);
      rig.setBone(BONE.rider, rider);
      rig.setBone(BONE.helper, helper);
    },
  };
}
