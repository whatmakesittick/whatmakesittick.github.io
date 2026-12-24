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
import { LAUNCH_FROM, OPEN_FROM } from '../model/phases';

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

const PLAIN_BALL: ShellSetup = { packing: 'ball', fuse: FUSE.default, air: 'on', angle: 'front' };

function viewWith(...on: readonly ChapterViewId[]): ChapterView {
  return { cut: on.includes('cut'), tint: on.includes('tint') };
}

function tagged(
  labels: readonly PartId[],
  ...extra: readonly PartId[]
): Pick<Preset, 'labels' | 'highlight'> {
  return { labels, highlight: [...labels, ...extra] };
}

export const PRESETS: Readonly<Record<PresetId, Preset>> = {
  box: {
    camera: 'bench',
    view: viewWith('cut'),
    speed: THREE_QUARTER_SPEED,
    startAt: 0,
    setup: PLAIN_BALL,
    ...tagged(['casing', 'stars', 'burstCharge', 'fuse', 'tube'], 'shell'),
  },
  launch: {
    camera: 'tube',
    view: viewWith(),
    speed: THREE_QUARTER_SPEED,
    startAt: LAUNCH_FROM,
    setup: PLAIN_BALL,
    ...tagged(['shell', 'tube', 'liftCharge', 'gas']),
  },
  fuse: {
    camera: 'tube',
    view: viewWith('cut'),
    speed: THREE_QUARTER_SPEED,
    startAt: FUSE_START,
    setup: { ...PLAIN_BALL, packing: 'double' },
    ...tagged(
      ['fuse', 'ember', 'burstCharge', 'stars', 'innerStars'],
      'casing',
      'shell',
      'tube',
      'gas',
    ),
  },
  round: {
    camera: 'ride',
    view: viewWith(),
    speed: THREE_QUARTER_SPEED,
    startAt: ROUND_START,
    setup: PLAIN_BALL,
    ...tagged(['shell', 'stars', 'trail'], 'casing'),
  },
  star: {
    camera: 'starPair',
    view: viewWith('cut', 'tint'),
    speed: HALF_SPEED,
    startAt: OPEN_FROM,
    setup: PLAIN_BALL,
    ...tagged(['firstColour', 'secondColour', 'burnFront', 'stars'], 'trail'),
  },
  pattern: {
    camera: 'pair',
    view: viewWith('cut', 'tint'),
    speed: THREE_QUARTER_SPEED,
    startAt: OPEN_FROM,
    setup: { ...PLAIN_BALL, packing: 'heart' },
    ...tagged(['stars', 'sheet', 'casing', 'burstCharge'], 'fuse'),
  },
};
