import type { ScenePreset } from '@core/scene/presetBinder';
import type { CameraView, MotorsChoice, PartId, PresetId, ViewOptions } from '../ids';
import { BATTERY_RANGE_KG } from '../model';

export interface ChapterControls {
  motors: MotorsChoice;
  batteryKg: number;
}

export type ChapterView = Omit<ViewOptions, 'labels'>;

export interface Preset extends ScenePreset<PartId, CameraView> {
  view: ChapterView;
  motors: MotorsChoice;
  stillAt: number;
}

export const DEFAULT_VIEW: ViewOptions = {
  airflow: false,
  forces: false,
  centreOfMass: false,
  labels: true,
};

export const CHAPTER_CONTROL_DEFAULTS: ChapterControls = {
  motors: 'all',
  batteryKg: BATTERY_RANGE_KG.default,
};

const NORMAL_SPEED = 1;
const SLOW_SPEED = 0.5;

const CHAPTER_START_S: Readonly<Record<PresetId, number>> = {
  board: 6,
  lift: 2,
  balance: 9.5,
  moving: 15,
  energy: 30,
  failure: 9.5,
};

const CHAPTER_STILL_S: Readonly<Record<PresetId, number>> = {
  ...CHAPTER_START_S,
  moving: 19.5,
  failure: 13,
};

const MOTOR_GROUPS: readonly PartId[] = ['cornerMotors', 'sideMotors', 'centreMotors'];

export const PRESETS: Record<PresetId, Preset> = {
  board: {
    camera: 'boardWide',
    speed: NORMAL_SPEED,
    view: { airflow: false, forces: false, centreOfMass: false },
    motors: 'all',
    startAt: CHAPTER_START_S.board,
    stillAt: CHAPTER_STILL_S.board,
    labels: ['deck', 'lightRim', 'bindings', 'battery', ...MOTOR_GROUPS, 'rider'],
    highlight: ['deck', 'lightRim', 'bindings', 'battery', ...MOTOR_GROUPS, 'propellers', 'rider'],
  },
  lift: {
    camera: 'liftLow',
    speed: SLOW_SPEED,
    view: { airflow: true, forces: true, centreOfMass: false },
    motors: 'all',
    startAt: CHAPTER_START_S.lift,
    stillAt: CHAPTER_STILL_S.lift,
    labels: ['propellers', 'wake', 'forceArrows', 'takeOffPad'],
    highlight: ['propellers', 'wake', 'forceArrows', ...MOTOR_GROUPS],
  },
  balance: {
    camera: 'motorClose',
    speed: NORMAL_SPEED,
    view: { airflow: false, forces: true, centreOfMass: true },
    motors: 'all',
    startAt: CHAPTER_START_S.balance,
    stillAt: CHAPTER_STILL_S.balance,
    labels: ['sideMotors', 'controllers', 'centreOfMass', 'rider', 'bindings'],
    highlight: ['sideMotors', 'controllers', 'centreOfMass', 'propellers', 'rider'],
  },
  moving: {
    camera: 'gorgeChase',
    speed: NORMAL_SPEED,
    view: { airflow: false, forces: true, centreOfMass: false },
    motors: 'all',
    startAt: CHAPTER_START_S.moving,
    stillAt: CHAPTER_STILL_S.moving,
    labels: ['forceArrows', 'wake', 'landingPlatform', 'gorge'],
    highlight: ['forceArrows', 'wake', 'deck', 'propellers', 'rider'],
  },
  energy: {
    camera: 'discsAbove',
    speed: NORMAL_SPEED,
    view: { airflow: true, forces: false, centreOfMass: false },
    motors: 'all',
    startAt: CHAPTER_START_S.energy,
    stillAt: CHAPTER_STILL_S.energy,
    labels: ['propellers', 'battery', 'controllers', 'wake'],
    highlight: ['propellers', 'battery', 'controllers'],
  },
  failure: {
    camera: 'failureClose',
    speed: SLOW_SPEED,
    view: { airflow: false, forces: true, centreOfMass: false },
    motors: 'oneOut',
    startAt: CHAPTER_START_S.failure,
    stillAt: CHAPTER_STILL_S.failure,
    labels: ['stoppedMotor', ...MOTOR_GROUPS, 'forceArrows'],
    highlight: ['stoppedMotor', ...MOTOR_GROUPS, 'propellers', 'forceArrows'],
  },
};
