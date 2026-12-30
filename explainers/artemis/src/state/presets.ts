import type { ScenePreset } from '@core/scene/presetBinder';
import type {
  CameraView,
  EngineId,
  FramingId,
  LookId,
  PartId,
  PresetId,
  SealId,
  StagingId,
  ViewOptions,
} from '../ids';
import { REAL_PASS, REST_UNITS } from '../model';

export type ChapterView = Omit<ViewOptions, 'labels'>;

export interface ChapterSetup {
  look: LookId;
  seal: SealId;
  engine: EngineId | null;
  staging: StagingId;
  pass: number;
  framing: FramingId;
  detail: boolean;
}

export interface Preset extends ScenePreset<PartId, CameraView> {
  view: ChapterView;
  speed: number;
  startAt: number;
  setup: ChapterSetup;
}

const FULL_SPEED = 1;
const HALF_SPEED = 0.5;

const AS_FLOWN: ChapterSetup = {
  look: 'outside',
  seal: 'one',
  engine: null,
  staging: 'drop',
  pass: REAL_PASS,
  framing: 'beside',
  detail: false,
};

const CUT_OPEN: ChapterSetup = { ...AS_FLOWN, look: 'cut' };
const NOTHING_ADDED: ChapterView = { path: false, gone: false };

export const PRESETS: Readonly<Record<PresetId, Preset>> = {
  cold: {
    camera: 'pad',
    speed: FULL_SPEED,
    startAt: REST_UNITS.cold,
    setup: AS_FLOWN,
    view: NOTHING_ADDED,
    labels: ['boosters', 'coreStage', 'upperStage', 'orion', 'escapeTower', 'launchTower'],
    highlight: [],
  },
  boosters: {
    camera: 'booster',
    speed: FULL_SPEED,
    startAt: 12,
    setup: CUT_OPEN,
    view: NOTHING_ADDED,
    labels: ['propellant', 'hollow', 'star', 'igniter', 'nozzle'],
    highlight: [],
  },
  core: {
    camera: 'core',
    speed: HALF_SPEED,
    startAt: 30,
    setup: CUT_OPEN,
    view: NOTHING_ADDED,
    labels: ['oxygenTank', 'hydrogenTank', 'oxygenPipe', 'engines'],
    highlight: [],
  },
  keep: {
    camera: 'climb',
    speed: HALF_SPEED,
    startAt: 28,
    setup: AS_FLOWN,
    view: { path: true, gone: true },
    labels: ['boosters', 'escapeTower', 'coreStage', 'upperStage', 'orion'],
    highlight: [],
  },
  moon: {
    camera: 'orbit',
    speed: FULL_SPEED,
    startAt: 60,
    setup: AS_FLOWN,
    view: { path: true, gone: false },
    labels: ['cabin', 'module', 'wings', 'moon', 'earth'],
    highlight: [],
  },
  home: {
    camera: 'capsule',
    speed: FULL_SPEED,
    startAt: 81.5,
    setup: AS_FLOWN,
    view: { path: true, gone: false },
    labels: ['cabin', 'heatShield', 'module'],
    highlight: [],
  },
};
