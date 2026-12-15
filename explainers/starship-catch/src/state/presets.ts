import type { ScenePreset } from '@core/scene/presetBinder';
import type { CameraView, PartId, PresetId, ViewId, ViewOptions } from '../ids';
import { SPEED_RANGE } from '../model';

export type ChapterView = Omit<ViewOptions, 'labels'>;

export interface Preset extends ScenePreset<PartId, CameraView> {
  view: ChapterView;
}

export const DEFAULT_VIEW: ViewOptions = { forces: false, path: false, arms: false, labels: true };

const REAL_TIME = SPEED_RANGE.default;
const HALF_SPEED = 0.5;
const QUARTER_SPEED = 0.25;

const OPENING_S = 48;
const FALL_START_S = 0;
const BEFORE_RELIGHT_S = 30;
const SLIDING_IN_S = 48;
const BEFORE_CONTACT_S = 54.5;
const BELLY_FLOP_S = 79;

function viewWith(...on: readonly Exclude<ViewId, 'labels'>[]): ChapterView {
  return { forces: on.includes('forces'), path: on.includes('path'), arms: on.includes('arms') };
}

export const PRESETS: Record<PresetId, Preset> = {
  why: {
    camera: 'towerWide',
    speed: REAL_TIME,
    view: viewWith(),
    startAt: OPENING_S,
    labels: ['arms', 'booster', 'tower', 'carriage'],
    highlight: ['booster', 'arms', 'carriage', 'launchMount'],
  },
  fall: {
    camera: 'fallChase',
    speed: REAL_TIME,
    view: viewWith('forces', 'path'),
    startAt: FALL_START_S,
    labels: ['forceArrows', 'gridFins', 'path', 'booster'],
    highlight: ['booster', 'gridFins', 'forceArrows', 'path'],
  },
  burn: {
    camera: 'burnChase',
    speed: HALF_SPEED,
    view: viewWith('forces'),
    startAt: BEFORE_RELIGHT_S,
    labels: ['plume', 'forceArrows', 'gridFins', 'tower'],
    highlight: ['booster', 'plume', 'forceArrows', 'tower'],
  },
  burnBay: {
    camera: 'bayLow',
    speed: HALF_SPEED,
    view: viewWith(),
    labels: ['boosterEngines', 'plume', 'gridFins'],
    highlight: ['booster', 'boosterEngines', 'plume'],
  },
  arms: {
    camera: 'armsWide',
    speed: HALF_SPEED,
    view: viewWith('path', 'arms'),
    startAt: SLIDING_IN_S,
    labels: ['arms', 'catchBeams', 'carriage', 'plume'],
    highlight: ['arms', 'carriage', 'catchBeams', 'booster', 'plume', 'path'],
  },
  weight: {
    camera: 'catchClose',
    speed: QUARTER_SPEED,
    view: viewWith('forces', 'arms'),
    startAt: BEFORE_CONTACT_S,
    labels: ['boosterCatchPoints', 'catchBeams', 'forceArrows', 'gridFins'],
    highlight: ['boosterCatchPoints', 'catchBeams', 'arms', 'gridFins', 'forceArrows', 'booster'],
  },
  ship: {
    camera: 'flipChase',
    speed: HALF_SPEED,
    view: viewWith('forces', 'path'),
    startAt: BELLY_FLOP_S,
    labels: ['heatShield', 'shipFlaps', 'shipEngines', 'shipCatchPoints'],
    highlight: ['ship', 'shipFlaps', 'heatShield', 'shipEngines', 'shipCatchPoints', 'plume'],
  },
};

const CHAPTER_OF: Readonly<Partial<Record<PresetId, PresetId>>> = { burnBay: 'burn' };

export function chapterOf(preset: PresetId): PresetId {
  return CHAPTER_OF[preset] ?? preset;
}
