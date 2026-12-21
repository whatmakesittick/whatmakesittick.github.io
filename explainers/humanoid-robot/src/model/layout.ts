import type { Point, Quat, RootTransform, Side } from '../ids';
import { CLOSING_STEP, FIT_KEYS, HEEL_STRIKES, STEP_LENGTH_M, STEP_SECONDS } from './phases';
import type { Footstep } from './phases';
import { GRASP_POINT, PELVIS_HEIGHT_M, SOLE_BELOW_ANKLE_M } from './skeleton';

export const STANCE_HALF_WIDTH = 0.12;
export const ANKLE_HEIGHT = SOLE_BELOW_ANKLE_M;
export const UNFINISHED_LIFT_M = 0.25;

const LAST_STRIKE_Z = 0;
const BACK_STEP_Z = -0.3;
const UNFINISHED_Z = 0.5;
const CRADLE_BELOW_PELVIS_M = 0.08;
const CENTIMETRES_PER_M = 100;

export interface Footfall extends Footstep {
  readonly ankle: Point;
}

export interface Fixture {
  readonly postX: number;
  readonly postZ: number;
  readonly postHeight: number;
  readonly postWidth: number;
  readonly hoistCentre: Point;
  readonly hoistSize: Point;
  readonly cradleTopY: number;
  readonly plateWidth: number;
  readonly plateDepth: number;
  readonly plateThickness: number;
}

export interface Bay {
  readonly upperPin: Point;
  readonly pinAxis: Point;
}

export interface HeldPart {
  readonly offset: Point;
  readonly quaternion: Quat;
}

function toCentimetre(metres: number): number {
  return Math.round(metres * CENTIMETRES_PER_M) / CENTIMETRES_PER_M;
}

function ankleAt(side: Side, z: number): Point {
  const x = side === 'right' ? -STANCE_HALF_WIDTH : STANCE_HALF_WIDTH;
  return [x, ANKLE_HEIGHT, toCentimetre(z)];
}

function strikeZ(index: number): number {
  return LAST_STRIKE_Z - (HEEL_STRIKES.length - 1 - index) * STEP_LENGTH_M;
}

function footfall(side: Side, lands: number, z: number): Footfall {
  return { side, lands, ankle: ankleAt(side, z) };
}

const TRAILING_INDEX = -1;

export const FOOTFALLS: readonly Footfall[] = [
  footfall('left', -STEP_SECONDS, strikeZ(TRAILING_INDEX)),
  ...HEEL_STRIKES.map(({ side, lands }, i) => footfall(side, lands, strikeZ(i))),
  footfall(CLOSING_STEP.side, CLOSING_STEP.lands, LAST_STRIKE_Z),
  footfall('right', FIT_KEYS.backStepRight, BACK_STEP_Z),
  footfall('left', FIT_KEYS.backStepLeft, BACK_STEP_Z),
];

export const UNFINISHED_ROOT: RootTransform = {
  position: [0, PELVIS_HEIGHT_M + UNFINISHED_LIFT_M, UNFINISHED_Z],
  yaw: 0,
  pitch: 0,
  roll: 0,
};

export const FIXTURE: Fixture = {
  postX: 0.55,
  postZ: UNFINISHED_Z,
  postHeight: 2.4,
  postWidth: 0.1,
  hoistCentre: [0, 2.24, UNFINISHED_Z],
  hoistSize: [0.28, 0.2, 0.22],
  cradleTopY: PELVIS_HEIGHT_M + UNFINISHED_LIFT_M - CRADLE_BELOW_PELVIS_M,
  plateWidth: 1.4,
  plateDepth: 0.46,
  plateThickness: 0.03,
};

export const BAY: Bay = { upperPin: [0, -0.06, -0.065], pinAxis: [1, 0, 0] };

export const PART = {
  housingDiameter: 0.065,
  housingLength: 0.2,
  rodDiameter: 0.014,
  eyeToEye: 0.3,
  massKg: 2.2,
  ratingN: 8000,
} as const;

export const PART_UPPER_EYE: Point = [0, PART.housingLength / 2, 0];
export const PART_ROD_EYE: Point = [0, PART.housingLength / 2 - PART.eyeToEye, 0];
export const PART_PIN_AXIS: Point = [1, 0, 0];

const QUARTER_TURN_ABOUT_X: Quat = [Math.SQRT1_2, 0, 0, Math.SQRT1_2];

export const PART_IN_HAND: HeldPart = {
  offset: GRASP_POINT.right,
  quaternion: QUARTER_TURN_ABOUT_X,
};
