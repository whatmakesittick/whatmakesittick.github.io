import type { ScenePreset } from '@core/scene/presetBinder';
import type { CameraView, Inputs, PartId, PresetId, ViewOptions } from '../ids';
import { OPENING, SPEED_RANGE, START_UNITS } from '../model';

export type ChapterSetup = Omit<Inputs, 'preset' | 'view'>;

export interface Preset extends ScenePreset<PartId, CameraView> {
  readonly view: Omit<ViewOptions, 'labels'>;
  readonly speed: number;
  readonly setup: ChapterSetup;
}

export const { preset: START_PRESET, view: OPENING_VIEW, ...ON_THE_GROUND } = OPENING;

const IN_ORBIT: ChapterSetup = { ...ON_THE_GROUND, sight: 'orbit' };
const IN_THE_FIELD: ChapterSetup = { ...ON_THE_GROUND, sight: 'field' };

const EVERY_CHAPTER = {
  speed: SPEED_RANGE.default,
  setup: ON_THE_GROUND,
  view: { lines: OPENING_VIEW.lines },
  highlight: [],
} as const;

export const PRESETS: Readonly<Record<PresetId, Preset>> = {
  curtains: {
    ...EVERY_CHAPTER,
    camera: 'sky',
    startAt: START_UNITS.curtains,
    labels: ['arc', 'rays', 'corona', 'fieldLine'],
  },
  colours: {
    ...EVERY_CHAPTER,
    camera: 'curtain',
    pauseAt: START_UNITS.colours,
    setup: IN_ORBIT,
    labels: [
      'green',
      'red',
      'violet',
      'pinkHem',
      'airliner',
      'station',
      'height100',
      'height200',
      'height300',
    ],
  },
  wind: {
    ...EVERY_CHAPTER,
    camera: 'whole',
    startAt: START_UNITS.wind,
    setup: IN_THE_FIELD,
    view: { lines: true },
    labels: ['solarWind', 'bowShock', 'magnetopause', 'magnetotail', 'earth'],
  },
  tail: {
    ...EVERY_CHAPTER,
    camera: 'tail',
    startAt: START_UNITS.tail,
    setup: IN_THE_FIELD,
    view: { lines: true },
    labels: ['reconnection', 'p1', 'p2', 'p3', 'p4', 'p5', 'jet', 'plasmoid'],
  },
  ring: {
    ...EVERY_CHAPTER,
    camera: 'ring',
    startAt: START_UNITS.ring,
    setup: IN_ORBIT,
    labels: ['oval', 'pole', 'pinChurchill'],
  },
  watch: {
    ...EVERY_CHAPTER,
    camera: 'sky',
    startAt: START_UNITS.watch,
    labels: ['patch', 'polaris', 'vega'],
  },
};
