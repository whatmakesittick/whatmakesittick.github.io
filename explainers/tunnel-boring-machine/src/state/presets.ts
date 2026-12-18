import type { ScenePreset } from '@core/scene/presetBinder';
import { CHAPTER_IDS } from '../ids';
import type { CameraView, ChapterId, CutId, PartId, PresetId, ViewId, ViewOptions } from '../ids';
import { CUT_BY_VIEW, MOMENTS, SPEED_RANGE } from '../model';

export type ChapterView = Omit<ViewOptions, 'labels'>;

export interface Preset extends ScenePreset<PartId, CameraView> {
  view: ChapterView;
}

export const DEFAULT_VIEW: ViewOptions = { ground: true, flow: false, forces: false, labels: true };

const REAL_RATE = SPEED_RANGE.default;
const STILL_FACE_BEFORE_DUST_S = 7;

const CUTTERHEAD_START_S = 0;
const PRESSURE_START_S = 4;
const PUSH_START_S = 8;
const RING_START_S = 48;
const TAIL_START_S = 66;
const BREAKTHROUGH_START_S = MOMENTS.firstDust - STILL_FACE_BEFORE_DUST_S;

function viewWith(...on: readonly Exclude<ViewId, 'labels'>[]): ChapterView {
  return {
    ground: on.includes('ground'),
    flow: on.includes('flow'),
    forces: on.includes('forces'),
  };
}

export const PRESETS: Record<PresetId, Preset> = {
  cutterhead: {
    camera: 'faceFront',
    speed: REAL_RATE,
    view: viewWith('ground'),
    startAt: CUTTERHEAD_START_S,
    labels: ['cutterhead', 'cutters', 'ground', 'shield'],
    highlight: ['cutterhead', 'cutters'],
  },
  pressure: {
    camera: 'sectionSide',
    speed: REAL_RATE,
    view: viewWith('ground', 'flow'),
    startAt: PRESSURE_START_S,
    labels: ['slurryChamber', 'airCushion', 'river', 'slurryPipes'],
    highlight: ['slurryChamber', 'airCushion', 'slurryPipes', 'river'],
  },
  push: {
    camera: 'jacksClose',
    speed: REAL_RATE,
    view: viewWith('ground', 'forces'),
    startAt: PUSH_START_S,
    labels: ['jacks', 'ring', 'shield', 'forceArrows'],
    highlight: ['jacks', 'ring', 'forceArrows'],
  },
  ring: {
    camera: 'ringBuild',
    speed: REAL_RATE,
    view: viewWith('ground'),
    startAt: RING_START_S,
    labels: ['erector', 'keySegment', 'ring', 'jacks'],
    highlight: ['erector', 'keySegment', 'ring'],
  },
  tail: {
    camera: 'tailCut',
    speed: REAL_RATE,
    view: viewWith('ground'),
    startAt: TAIL_START_S,
    labels: ['tailSeal', 'grout', 'ring', 'shield'],
    highlight: ['tailSeal', 'grout', 'ring'],
  },
  breakthrough: {
    camera: 'shaftLow',
    speed: REAL_RATE,
    view: viewWith('ground'),
    startAt: BREAKTHROUGH_START_S,
    labels: ['portal', 'cutterhead', 'shaft'],
    highlight: ['portal', 'cutterhead', 'shaft'],
  },
  long: {
    camera: 'longSection',
    speed: REAL_RATE,
    view: viewWith('ground', 'flow'),
    labels: ['river', 'gantries', 'ring', 'ground'],
    highlight: ['gantries', 'ring', 'river'],
  },
  shaftTop: {
    camera: 'shaftTop',
    speed: REAL_RATE,
    view: viewWith('ground'),
    labels: ['portal', 'shaft', 'cutterhead'],
    highlight: ['portal', 'cutterhead'],
  },
  behindHead: {
    camera: 'behindHead',
    speed: REAL_RATE,
    view: viewWith('ground'),
    labels: ['cutterhead', 'shield', 'portal', 'ground'],
    highlight: ['cutterhead', 'shield', 'portal'],
  },
};

const CHIP_CHAPTERS: Readonly<Record<Exclude<PresetId, ChapterId>, ChapterId>> = {
  long: 'tail',
  shaftTop: 'breakthrough',
  behindHead: 'breakthrough',
};

function isChapter(preset: PresetId): preset is ChapterId {
  return (CHAPTER_IDS as readonly PresetId[]).includes(preset);
}

export function chapterOf(preset: PresetId): ChapterId {
  return isChapter(preset) ? preset : CHIP_CHAPTERS[preset];
}

export function cutOf(preset: PresetId): CutId {
  return CUT_BY_VIEW[PRESETS[preset].camera];
}
