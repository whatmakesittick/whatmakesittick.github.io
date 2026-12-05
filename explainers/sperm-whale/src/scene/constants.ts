import { toRadians } from '@core/math';
import { CHASE_ROLL_DEG } from '../model/chases';
import type { EaseSpec } from './parts/group/displayEase';

export const AMPLITUDE_EASE_PER_S = 0.5;
export const GROUP_HIDDEN_BELOW_M = 160;

export const FLUKE_UP = {
  archRiseS: [0.5, 6],
  archFallS: [16, 20],
} as const;

export const ROLL_EASE: EaseSpec = {
  ratePerS: toRadians(CHASE_ROLL_DEG) / 1.2,
  holdS: 1.3,
  softenS: 0.12,
};

export const ARCH_EASE: EaseSpec = { ratePerS: 2.5, holdS: 0, softenS: 0.08 };

export const BREATH = {
  liftM: 0.3,
  riseTo: 0.2,
  fallFrom: 0.4,
  fallTo: 0.9,
} as const;

export const SURFACE_REST = {
  leaveS: [-20, 2],
  arriveBeforeEndS: 25,
} as const;

export const JAW = {
  gapeFromM: 3,
  wideAtM: 0.5,
  openS: 1.2,
  wideS: 0.4,
  closeS: 0.9,
  swallowM: 0.6,
} as const;

export const TURN = {
  fullRateRadPerS: 0.2,
  derivativeStepUnits: 0.5,
  homing: 0.35,
  homingFullRad: toRadians(18),
  jerk: 0.45,
  jerkS: 0.4,
} as const;

export const FLIPPER = {
  brakeFullMs2: 0.12,
  derivativeStepS: 0.5,
  rollFullRad: toRadians(CHASE_ROLL_DEG),
} as const;

export const CALF_LOOK = {
  leaveS: [-40, -5, 60, 110],
  returnBeforeEndS: [110, 40],
  returnAfterStartS: [20, 70],
} as const;

export interface RestingMember {
  readonly floatM: number;
  readonly idlePeriodS: number;
  readonly idleOffset: number;
  readonly heaveM: number;
  readonly pitchRad: number;
  readonly rollRad: number;
  readonly strokeAmplitude: number;
  readonly strokePeriodS: number;
  readonly lookYawRad: number;
  readonly lookTurn: number;
}

export const CALF_REST: RestingMember = {
  floatM: 0.62,
  idlePeriodS: 5.4,
  idleOffset: 0.31,
  heaveM: 0.05,
  pitchRad: toRadians(1.2),
  rollRad: toRadians(1.5),
  strokeAmplitude: 0.14,
  strokePeriodS: 4.5,
  lookYawRad: toRadians(-9),
  lookTurn: 0.35,
};

export const BABYSITTER_REST: RestingMember = {
  floatM: 0.03,
  idlePeriodS: 8.1,
  idleOffset: 0.73,
  heaveM: 0.06,
  pitchRad: toRadians(0.7),
  rollRad: toRadians(1),
  strokeAmplitude: 0.05,
  strokePeriodS: 6.75,
  lookYawRad: 0,
  lookTurn: 0,
};

export const GROUP_BLOWS = {
  calf: { periodUnits: 40, offsetUnits: 11, lengthUnits: 7, scale: 0.42 },
  babysitter: { periodUnits: 50, offsetUnits: 31, lengthUnits: 7, scale: 0.85 },
} as const;
