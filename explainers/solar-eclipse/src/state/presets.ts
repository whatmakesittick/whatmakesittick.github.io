import type { ScenePreset } from '@core/scene/presetBinder';
import type { CameraView, Inputs, PartId, PresetId, ViewOptions } from '../ids';
import { EXPOSURE_RANGE, SPEED_RANGE, START_UNITS } from '../model';

export type ChapterView = Omit<ViewOptions, 'labels'>;
export type ChapterSetup = Omit<Inputs, 'preset' | 'view'>;

export interface Preset extends ScenePreset<PartId, CameraView> {
  readonly view: ChapterView;
  readonly speed: number;
  readonly setup: ChapterSetup;
}

const AT_TARIFA: ChapterSetup = {
  sight: 'space',
  event: 'aug2',
  place: 'tarifa',
  pinned: false,
  moonKm: null,
  distance: 'near',
  probeKm: null,
  gaze: 'sky',
  exposure: EXPOSURE_RANGE.default,
};

const NOTHING_ADDED: ChapterView = { track: false, glasses: false };
const EVERY_CHAPTER = {
  speed: SPEED_RANGE.default,
  setup: AT_TARIFA,
  view: NOTHING_ADDED,
  highlight: [],
} as const;

export const PRESETS: Readonly<Record<PresetId, Preset>> = {
  shadow: {
    ...EVERY_CHAPTER,
    camera: 'shadow',
    startAt: START_UNITS.shadow,
    labels: ['moon', 'umbra', 'penumbra', 'spot', 'earth'],
  },
  discs: {
    ...EVERY_CHAPTER,
    camera: 'disc',
    pauseAt: START_UNITS.discs,
    setup: { ...AT_TARIFA, sight: 'sun', place: 'luxor' },
    labels: ['moonDisc', 'sunDisc'],
  },
  months: {
    ...EVERY_CHAPTER,
    camera: 'months',
    pauseAt: START_UNITS.months,
    setup: { ...AT_TARIFA, place: 'luxor' },
    labels: ['orbit', 'sunLine', 'moonFebruary', 'moonAugust'],
  },
  track: {
    ...EVERY_CHAPTER,
    camera: 'spot',
    startAt: START_UNITS.track,
    view: { track: true, glasses: false },
    labels: ['spot', 'trackNow'],
  },
  ground: {
    ...EVERY_CHAPTER,
    camera: 'horizon',
    startAt: START_UNITS.ground,
    setup: { ...AT_TARIFA, sight: 'ground' },
    labels: ['lighthouse', 'morocco', 'spain', 'glow', 'venus', 'jupiter'],
  },
  corona: {
    ...EVERY_CHAPTER,
    camera: 'edge',
    startAt: START_UNITS.corona,
    setup: { ...AT_TARIFA, sight: 'sun' },
    labels: ['bead', 'diamond', 'pinkRim', 'prominence', 'corona', 'streamer'],
  },
};
