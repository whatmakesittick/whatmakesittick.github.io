import { Matrix4, Vector3 } from 'three';
import type { Group } from 'three';
import type { Steps } from '@core/scene/pacing';
import { Rig } from '../../../geometry/repair/rig';
import { movedLine } from '../../../geometry/repair/softLine';
import { addRestraint } from '../arm/restraint';
import { buildBatch, createBatch } from '../looks';
import type { RepairKit, Skin } from '../looks';
import { WARMTH } from '../tones';
import { addBrief, addNeckRing, addTorso } from './body';
import { DRIVER_ON_HIP, addBit, addDriver, bitTurn } from './driver';
import { LEFT, RIGHT, gripCurl, solveFigure } from './figure';
import type { FigureJoints, FigurePose, Limb, Side } from './figure';
import { addCuffBook, addGear } from './gear';
import { DIGITS, addGlove, digitLine } from './glove';
import { addHelmet } from './helmet';
import { addArm, addBoot, addLeg, addLoopTab, onForearm } from './limbs';
import { addPack } from './pack';

export interface SpacewalkerOptions {
  readonly stripes: boolean;
  readonly footPlate: boolean;
}

export interface Spacewalker {
  readonly group: Group;
  setPose(pose: FigurePose, driverPlace?: Matrix4, driverTurn?: number): FigureJoints;
}

const SIDES = [LEFT, RIGHT] as const;
const BONE = { torso: 0, pelvis: 1, hands: 2, feet: 4, tool: 6, plate: 7, bit: 8 } as const;
const BONES = 9;
const LIMBS = 4;
const ROUND = { elbow: 0.095, knee: 0.13 } as const;
const BEYOND = 0.1;
const CUFF_BOOK = { along: 0.13, sideways: 0.05, out: 0.085, turn: 0.45 } as const;

const sideIndex = (side: Side): number => (side === LEFT ? 0 : 1);
const legIndex = (side: Side): number => SIDES.length + sideIndex(side);
const digitIndex = (side: Side, digit: number): number => sideIndex(side) * DIGITS + digit;

function cuffPlace(): Matrix4 {
  const { along, sideways, out, turn } = CUFF_BOOK;
  return onForearm(along, sideways, out)
    .multiply(new Matrix4().makeRotationY(turn))
    .multiply(new Matrix4().makeRotationX(Math.PI / 2));
}

const beyond = (end: Matrix4, reach: number): Vector3 => new Vector3(0, reach, 0).applyMatrix4(end);

export function* createSpacewalker(
  kit: RepairKit,
  look: Omit<Skin, 'rig'>,
  { stripes, footPlate }: SpacewalkerOptions,
): Steps<Spacewalker> {
  const rig = new Rig({ bones: BONES, limbs: LIMBS, curves: SIDES.length * DIGITS });
  const parts = createBatch(rig).warm(WARMTH.suit).on(BONE.torso);
  addTorso(kit, parts);
  addNeckRing(parts);
  yield;
  addHelmet(kit, parts.warm(WARMTH.visor));
  yield;
  addPack(kit, parts.warm(WARMTH.pack), stripes);
  yield;
  addGear(kit, parts);
  yield;
  addBrief(kit, parts.warm(WARMTH.suit).on(BONE.pelvis));
  for (const side of SIDES) {
    addArm(kit, parts.on(rig.limb(sideIndex(side))), side);
    addLoopTab(parts);
    yield;
    addLeg(kit, parts.on(rig.limb(legIndex(side))), side, stripes);
    yield;
    addBoot(kit, parts.on(BONE.feet + sideIndex(side)), side);
    yield;
    parts.warm(WARMTH.gloves);
    addGlove(kit, parts, side, BONE.hands + sideIndex(side), (digit) =>
      rig.curve(digitIndex(side, digit)),
    );
    parts.warm(WARMTH.suit);
    yield;
  }
  addCuffBook(parts.on(rig.limb(sideIndex(LEFT))), cuffPlace());
  addDriver(parts.warm(WARMTH.arm).on(BONE.tool));
  addBit(parts.on(BONE.bit));
  if (footPlate) addRestraint(parts.on(BONE.plate).warm(WARMTH.arm));
  yield;
  const name = stripes ? 'walker-striped' : 'walker-plain';
  const group = buildBatch(kit, parts, name, { ...look, rig });

  const place = (index: number, limb: Limb, end: Vector3, round: number) =>
    rig.setLimb(index, { ...limb, end, round });

  const setHand = (pose: FigurePose, joints: FigureJoints, side: Side) => {
    const { curl, radius } = pose.hands[side];
    const hand = joints.hands[side];
    rig.setBone(BONE.hands + sideIndex(side), hand);
    for (let digit = 0; digit < DIGITS; digit += 1)
      rig.setCurve(
        digitIndex(side, digit),
        movedLine(digitLine(digit, side, curl ?? gripCurl(radius)), hand),
      );
  };

  const setPose = (
    pose: FigurePose,
    driverPlace: Matrix4 = DRIVER_ON_HIP,
    driverTurn = 0,
  ): FigureJoints => {
    const joints = solveFigure(pose);
    rig.setBone(BONE.torso, joints.torso);
    rig.setBone(BONE.pelvis, joints.pelvis);
    const { arms, legs, hands, feet } = joints;
    SIDES.forEach((side) => {
      const i = sideIndex(side);
      setHand(pose, joints, side);
      rig.setBone(BONE.feet + i, feet[side]);
      place(i, arms[side], beyond(hands[side], BEYOND), ROUND.elbow);
      place(legIndex(side), legs[side], beyond(feet[side], -BEYOND), ROUND.knee);
    });
    const driver =
      driverPlace === DRIVER_ON_HIP ? joints.torso.clone().multiply(driverPlace) : driverPlace;
    rig.setBone(BONE.tool, driver);
    rig.setBone(BONE.bit, driver.clone().multiply(bitTurn(driverTurn)));
    return joints;
  };
  return { group, setPose };
}
