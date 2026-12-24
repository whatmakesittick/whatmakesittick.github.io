import type { ScenePreset } from '@core/scene/presetBinder';
import type {
  AirId,
  AngleId,
  CameraView,
  PackingId,
  PartId,
  PresetId,
  ViewId,
  ViewOptions,
} from '../ids';
import { FUSE } from '../model/flight';
import { BURST_FROM, LAUNCH_FROM, OPEN_FROM } from '../model/phases';

type ChapterViewId = Exclude<ViewId, 'labels'>;

export type ChapterView = Omit<ViewOptions, 'labels'>;

export interface ShellSetup {
  packing: PackingId;
  fuse: number;
  air: AirId;
  angle: AngleId;
}

export interface Preset extends ScenePreset<PartId, CameraView> {
  view: ChapterView;
  speed: number;
  startAt: number;
  setup: ShellSetup;
}

const THREE_QUARTER_SPEED = 0.75;
const HALF_SPEED = 0.5;

const FUSE_START = 8.5;
const ROUND_START = 18.4;
const PATTERN_LEAD_S = 2;
const PATTERN_START = BURST_FROM - PATTERN_LEAD_S * THREE_QUARTER_SPEED;

const PLAIN_BALL: ShellSetup = { packing: 'ball', fuse: FUSE.default, air: 'on', angle: 'front' };

function viewWith(...on: readonly ChapterViewId[]): ChapterView {
  return { cut: on.includes('cut'), tint: on.includes('tint') };
}

const ALL_BRIGHT: Pick<Preset, 'highlight'> = { highlight: [] };

export const PRESETS: Readonly<Record<PresetId, Preset>> = {
  box: {
    camera: 'bench',
    view: viewWith('cut'),
    speed: THREE_QUARTER_SPEED,
    startAt: 0,
    setup: PLAIN_BALL,
    labels: ['casing', 'stars', 'burstCharge', 'fuse', 'tube', 'shell'],
    ...ALL_BRIGHT,
  },
  launch: {
    camera: 'tube',
    view: viewWith(),
    speed: THREE_QUARTER_SPEED,
    startAt: LAUNCH_FROM,
    setup: PLAIN_BALL,
    labels: ['shell', 'tube', 'liftCharge', 'gas'],
    ...ALL_BRIGHT,
  },
  fuse: {
    camera: 'tube',
    view: viewWith('cut'),
    speed: THREE_QUARTER_SPEED,
    startAt: FUSE_START,
    setup: { ...PLAIN_BALL, packing: 'double' },
    labels: ['fuse', 'ember', 'burstCharge', 'stars', 'innerStars'],
    ...ALL_BRIGHT,
  },
  round: {
    camera: 'ride',
    view: viewWith(),
    speed: THREE_QUARTER_SPEED,
    startAt: ROUND_START,
    setup: PLAIN_BALL,
    labels: ['shell', 'stars', 'trail'],
    ...ALL_BRIGHT,
  },
  star: {
    camera: 'starPair',
    view: viewWith('cut', 'tint'),
    speed: HALF_SPEED,
    startAt: OPEN_FROM,
    setup: PLAIN_BALL,
    labels: ['firstColour', 'secondColour', 'burnFront', 'stars', 'shell'],
    ...ALL_BRIGHT,
  },
  pattern: {
    camera: 'ride',
    view: viewWith('cut', 'tint'),
    speed: THREE_QUARTER_SPEED,
    startAt: PATTERN_START,
    setup: { ...PLAIN_BALL, packing: 'heart' },
    labels: ['stars', 'sheet', 'casing', 'burstCharge', 'shell'],
    ...ALL_BRIGHT,
  },
};
