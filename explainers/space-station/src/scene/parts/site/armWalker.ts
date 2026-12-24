import { Matrix4, Vector3 } from 'three';
import { clamp, lerp, smoothstep } from '@core/math';
import { spot } from '../../geometry/repair/solids';
import type { Point3 } from '../../geometry/repair/solids';
import { BAY } from '../repair/bay/places';
import { BOLTS, INBOARD_RAIL } from '../repair/dimensions';
import { DRIVER_GRIP, DRIVER_ON_HIP } from '../repair/suit/driver';
import { BODY, LEFT, RIGHT, bothSides, leanedIn, pair, withinReach } from '../repair/suit/figure';
import type { FigurePose, FootTarget, Side } from '../repair/suit/figure';
import { mixFrames, placeOf, shifted } from './frames';
import { gripAround, gripOn, handAt, idleGrip, mixGrips } from './grips';
import type { Grip } from './grips';
import { plugAtHand } from './lines';
import { oldModuleAt, oldSlideOf, spareModuleAt, spareSlideOf } from './modules';
import { sway } from './moment';
import type { Moment, Performer } from './moment';
import { PUMP_SLIDE_LENGTH } from '../../../model/site';
import { arrivingHands, facingTruss, mixStances, play } from './stances';
import type { GripPlan, Plan, Stance } from './stances';
import { WHEN, during } from './when';
import type { Span } from './when';

export interface ArmPerformer extends Performer {
  readonly driverPlace: Matrix4;
  readonly driverTurn: number;
  readonly plateYaw: number;
}

const RAIL_HELD_AT = { height: 1.1, reach: 0.485, spread: 0.26 } as const;
const RAIL_MIDDLE = (INBOARD_RAIL.from + INBOARD_RAIL.to) / 2;
const RAIL_END = INBOARD_RAIL.to - 0.05;
const LET_GO = { from: 0.03, to: 0.16, back: 0.08, follow: 0.25, curl: 0.35 } as const;
const NEAREST_TO_TRUSS = 1.36;
const ROLL = -0.2;
const LEAN_LIMIT = 0.24;
const ELBOW: Point3 = [0.75, -1, -0.35];
const STANCE = { x: 0.137, turnOut: 0.12, knee: 0.18, back: -0.035 } as const;
const COMING = new Vector3(-1.1, 1.7, 0.3);
const DRIVER_SEAT = 1.04;

const HOLDING = new Matrix4()
  .makeBasis(new Vector3(0, -1, 0), new Vector3(0, 0, -1), new Vector3(1, 0, 0))
  .setPosition(
    INBOARD_RAIL.x - RAIL_HELD_AT.reach,
    RAIL_MIDDLE,
    INBOARD_RAIL.z + RAIL_HELD_AT.height,
  )
  .multiply(new Matrix4().makeTranslation(0, RAIL_HELD_AT.height, 0))
  .multiply(new Matrix4().makeRotationZ(ROLL))
  .multiply(new Matrix4().makeTranslation(0, -RAIL_HELD_AT.height, 0));

const standOff = (slide: number): number =>
  Math.max(0, NEAREST_TO_TRUSS - PUMP_SLIDE_LENGTH * slide - RAIL_MIDDLE);

function holding(module: Matrix4, slide: number): Stance {
  const aside = new Matrix4().makeTranslation(0, standOff(slide), 0);
  const reachingIn = clamp(standOff(slide) / (NEAREST_TO_TRUSS - RAIL_MIDDLE), 0, 1);
  return {
    frame: module.clone().multiply(aside).multiply(HOLDING),
    lean: lerp(0.05, 0.12, reachingIn),
    twist: lerp(0.04, 0.42, reachingIn),
  };
}

const withOld = ({ repair }: Moment): Stance => holding(oldModuleAt(repair), oldSlideOf(repair));
const withSpare = ({ repair }: Moment): Stance =>
  holding(spareModuleAt(repair), spareSlideOf(repair));

const atPlugs = (): Stance => ({
  frame: facingTruss(0.5, 1.4, 1.58, { feetLeft: 0.42 }),
  lean: 0.16,
  twist: -0.12,
  plateYaw: -1.45,
});

const lookingIn = (): Stance => ({
  frame: facingTruss(-0.95, 1.5, 0.75, { bodyLeft: -0.5 }),
  lean: 0.34,
  twist: -0.1,
  plateYaw: -1.1,
});

const standingBy = (): Stance => ({
  frame: facingTruss(-1.55, 2.05, 0.9, { bodyLeft: -0.75 }),
  lean: 0.06,
  twist: -0.1,
  plateYaw: -0.7,
});

const { firstWalk, secondWalk, cables, bolts, old, spare } = WHEN;
const OLD_GONE = old.carry[1] + 0.25;

const STANCES: Plan<Stance> = [
  [firstWalk.come[0], cables.off[1], atPlugs],
  [bolts.off[0] - 0.4, OLD_GONE, withOld],
  [OLD_GONE + 2, firstWalk.leave[1], lookingIn],
  [secondWalk.come[0], bolts.on[1] + 0.1, withSpare],
  [bolts.on[1] + 2.2, secondWalk.leave[1], standingBy],
];
const STEP_BACK = mixStances(new Vector3(0, 0.75, -0.1));

const isArriving = (phase: number): boolean => phase < cables.off[1] || phase > bolts.on[1] + 2.2;

export function armStanceAt(moment: Moment): Stance {
  const stance = play(STANCES, moment, STEP_BACK);
  if (!isArriving(moment.phase)) return stance;
  const away = 1 - smoothstep(moment.repair.walkers);
  return { ...stance, frame: shifted(stance.frame, COMING.clone().multiplyScalar(away)) };
}

function onRail(module: Matrix4, slide: number, side: Side): Grip {
  const place = RAIL_MIDDLE + standOff(slide) - side * RAIL_HELD_AT.spread;
  const over = place - RAIL_END;
  const free = smoothstep(over, LET_GO.from, LET_GO.to);
  const along =
    Math.max(INBOARD_RAIL.from, Math.min(place, RAIL_END)) + free * Math.min(over, LET_GO.follow);
  const bar = new Vector3(INBOARD_RAIL.x - LET_GO.back * free, along, INBOARD_RAIL.z).applyMatrix4(
    module,
  );
  const grip = gripOn('levelRail', bar, side);
  return { ...grip, curl: lerp(grip.curl, LET_GO.curl, free) };
}

const onOld =
  (side: Side) =>
  ({ repair }: Moment): Grip =>
    onRail(oldModuleAt(repair), oldSlideOf(repair), side);
const onSpare =
  (side: Side) =>
  ({ repair }: Moment): Grip =>
    onRail(spareModuleAt(repair), spareSlideOf(repair), side);

const onPlug = (moment: Moment): Grip => {
  const plug = plugAtHand(moment.repair);
  const way = new Vector3(0, 1, 0).transformDirection(plug);
  return gripAround('plug', placeOf(plug), way, armStanceAt(moment).frame, RIGHT);
};

const onCover = (): Grip => gripOn('open', new Vector3(0.02, 0.985, 0.16), LEFT);

const onTruss = (): Grip =>
  gripOn('levelRail', new Vector3(-0.72, BAY.front + 0.072, -BAY.railZ - 0.02), LEFT);

const checkingBay = ({ phase }: Moment): Grip =>
  gripOn(
    'open',
    new Vector3(
      -0.42 + 0.22 * sway(phase * 1.5, 2),
      0.86 + 0.05 * sway(phase, 5),
      -0.24 + 0.2 * sway(phase * 1.3, 1),
    ),
    RIGHT,
  );

const idle =
  (side: Side) =>
  (moment: Moment): Grip =>
    idleGrip(armStanceAt(moment).frame, side, moment.phase);

const ONE_HAND_FROM = during(spare.slide, 0.57);

const LEFT_HAND: GripPlan = [
  [firstWalk.come[0], cables.off[1] - 0.04, onCover],
  [bolts.off[0] - 0.36, OLD_GONE - 0.05, onOld(LEFT)],
  [OLD_GONE + 0.6, OLD_GONE + 1.4, idle(LEFT)],
  [OLD_GONE + 2.2, firstWalk.leave[1], onTruss],
  [secondWalk.come[0], bolts.on[1] + 0.3, onSpare(LEFT)],
  [bolts.on[1] + 1.7, secondWalk.leave[1], idle(LEFT)],
];
const RIGHT_HAND: GripPlan = [
  [firstWalk.come[0], cables.off[1], onPlug],
  [old.slide[0] + 1.6, OLD_GONE - 0.1, onOld(RIGHT)],
  [OLD_GONE + 0.5, OLD_GONE + 1.4, idle(RIGHT)],
  [OLD_GONE + 2.1, firstWalk.leave[1], checkingBay],
  [secondWalk.come[0], ONE_HAND_FROM, onSpare(RIGHT)],
  [bolts.on[1] + 1.9, secondWalk.leave[1], idle(RIGHT)],
];
export const armHands = pair(LEFT_HAND, RIGHT_HAND);

interface DriverUse {
  readonly taken: number;
  readonly on: number;
  readonly off: number;
  readonly back: number;
}

const REACHING = 0.6;
const SHOWN_SPIN = 9;
const driverUse = ([from, to]: Span): DriverUse => ({
  taken: from - 0.85,
  on: from - 0.1,
  off: to + 0.05,
  back: to + 0.85,
});
const DRIVER_USES: readonly DriverUse[] = [driverUse(bolts.off), driverUse(bolts.on)];

const driverOnBolt = ({ phase, repair }: Moment): Matrix4 => {
  const [x, , z] = BOLTS[0];
  const turning = repair.boltsOn > 0 && repair.boltsOn < BOLTS.length ? 1 : 0;
  const shake = 0.004 * turning * Math.sin(phase * 90);
  return new Matrix4()
    .makeBasis(new Vector3(0, 0, -1), new Vector3(1, 0, 0), new Vector3(0, -1, 0))
    .setPosition(x, DRIVER_SEAT + shake, z);
};

const WAIST: Point3 = [0, BODY.waist - 0.012, STANCE.back];
const WAIST_AT = spot(WAIST);

interface DriverState {
  readonly place: Matrix4;
  readonly onBolt: number;
  readonly inHand: number;
}

function driverAt(moment: Moment, frame: Matrix4): DriverState {
  const holster = frame.clone().multiply(WAIST_AT).multiply(DRIVER_ON_HIP);
  const { phase } = moment;
  const use = DRIVER_USES.find(
    ({ taken, back }) => phase > taken - REACHING && phase < back + REACHING,
  );
  if (!use) return { place: holster, onBolt: 0, inHand: 0 };
  const { taken, on, off, back } = use;
  const onBolt = smoothstep(phase, taken, on) * (1 - smoothstep(phase, off, back));
  const inHand =
    smoothstep(phase, taken - REACHING, taken) * (1 - smoothstep(phase, back, back + REACHING));
  return { place: mixFrames(holster, driverOnBolt(moment), onBolt), onBolt, inHand };
}

function driverGrip({ place, onBolt }: DriverState): Grip {
  const bar = new Vector3(...DRIVER_GRIP).applyMatrix4(place);
  return mixGrips(gripOn('hip', bar, RIGHT), gripOn('driver', bar, RIGHT), onBolt);
}

const onPlate = (): Readonly<Record<Side, FootTarget>> =>
  bothSides((side) => ({
    ankle: [side * STANCE.x, BODY.ankle, 0],
    toe: [side * STANCE.turnOut, 0, 1],
    knee: [side * STANCE.knee, 0, 1],
  }));

export function armWalkerAt(moment: Moment): ArmPerformer {
  const { phase } = moment;
  const { frame, lean, twist, plateYaw = 0 } = armStanceAt(moment);
  const driver = driverAt(moment, frame);
  const [left, free] = arrivingHands(
    [play(armHands[LEFT], moment, mixGrips), play(armHands[RIGHT], moment, mixGrips)],
    frame,
    moment,
  );
  const right = mixGrips(free, driverGrip(driver), driver.inHand);
  const pose: FigurePose = {
    waist: [WAIST[0] + 0.012 * sway(phase, 3), WAIST[1], WAIST[2] + 0.01 * sway(phase, 7)],
    lean: lean + 0.02 * sway(phase, 1),
    twist: twist + 0.03 * sway(phase, 4),
    feet: onPlate(),
    hands: pair(handAt(left, frame, LEFT, ELBOW), handAt(right, frame, RIGHT, ELBOW)),
  };
  return {
    frame,
    plateYaw,
    pose: withinReach(leanedIn(pose, LEAN_LIMIT, false)),
    driverPlace: frame.clone().invert().multiply(driver.place),
    driverTurn: SHOWN_SPIN * moment.repair.boltsOn,
  };
}
