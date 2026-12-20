import type { MomentId, PhaseId, Side } from '../ids';

export const CYCLE_SECONDS = 30;
export const STEP_SECONDS = 0.7;
export const STEP_LENGTH_M = 0.4;
export const STEP_COUNT = 14;
export const CROUCH_KNEE_DEG = 40;

const TENTHS = 10;

export interface Footstep {
  readonly side: Side;
  readonly lands: number;
}

export interface PhaseSpan {
  readonly id: PhaseId;
  readonly start: number;
  readonly end: number;
}

function toTenth(seconds: number): number {
  return Math.round(seconds * TENTHS) / TENTHS;
}

function sideOfStep(index: number): Side {
  return index % 2 === 0 ? 'right' : 'left';
}

export const HEEL_STRIKES: readonly Footstep[] = Array.from({ length: STEP_COUNT }, (_, i) => ({
  side: sideOfStep(i),
  lands: toTenth(i * STEP_SECONDS),
}));

export const CLOSING_STEP: Footstep = { side: 'right', lands: 9.6 };

export const FIT_KEYS = {
  settleStart: 9.8,
  crouched: 11.2,
  reachStart: 11.2,
  liftSlip: 11.5,
  prePin: 13.2,
  bump: 13.6,
  backedOut: 14.0,
  upperSeated: 14.2,
  missUpperSeated: 14.6,
  rodSeated: 15.6,
  missRodSeated: 15.8,
  pressed: 16.2,
  fingersOpen: 16.6,
  withdrawn: 17.6,
  risen: 18.4,
  backStepRight: 19.0,
  backStepLeft: 19.7,
  stood: 20.0,
  flexStart: 21.0,
  flexPeak: 22.25,
  flexEnd: 23.5,
  headLiftStart: 24.0,
  headUp: 26.0,
  lightOn: 26.6,
} as const;

export type FitKey = keyof typeof FIT_KEYS;

export const PHASES: readonly PhaseSpan[] = [
  { id: 'walk', start: 0, end: FIT_KEYS.settleStart },
  { id: 'settle', start: FIT_KEYS.settleStart, end: FIT_KEYS.reachStart },
  { id: 'reach', start: FIT_KEYS.reachStart, end: FIT_KEYS.prePin },
  { id: 'seat', start: FIT_KEYS.prePin, end: FIT_KEYS.pressed },
  { id: 'release', start: FIT_KEYS.pressed, end: FIT_KEYS.withdrawn },
  { id: 'stepBack', start: FIT_KEYS.withdrawn, end: FIT_KEYS.stood },
  { id: 'wake', start: FIT_KEYS.stood, end: CYCLE_SECONDS },
];

export function phaseAt(seconds: number): PhaseId {
  const span = PHASES.find(({ end }, i) => seconds < end || i === PHASES.length - 1);
  return (span ?? PHASES[PHASES.length - 1]).id;
}

export const MOMENTS: Readonly<Record<MomentId, number>> = {
  firstStep: HEEL_STRIKES[0].lands,
  lastStep: HEEL_STRIKES[HEEL_STRIKES.length - 1].lands,
  crouched: FIT_KEYS.crouched,
  upperSeated: FIT_KEYS.upperSeated,
  rodSeated: FIT_KEYS.rodSeated,
  kneeFlex: FIT_KEYS.flexPeak,
  awake: FIT_KEYS.lightOn,
};
