import type { ScenePreset } from '@core/scene/presetBinder';
import type {
  CameraView,
  EndingId,
  FramingId,
  MachineId,
  PartId,
  PresetId,
  ViewId,
  ViewOptions,
} from '../ids';
import { MOMENTS, REPLAY_END_FROM } from '../model/phases';
import { SPEED_RANGE } from '../model/playback';

export type ChapterView = Omit<ViewOptions, 'labels'>;

type ChapterViewId = Exclude<ViewId, 'labels'>;

export interface ShotSetup {
  twist: number | null;
  ending: EndingId;
  temperature: null;
}

export type ViewVariant = 'side';

export interface Preset extends ScenePreset<PartId, CameraView> {
  view: ChapterView;
  machine: MachineId;
  variant?: ViewVariant;
  setup?: ShotSetup;
}

type Tags = Pick<Preset, 'labels' | 'highlight'>;

const THREE_QUARTER_SPEED = 0.75;
const HALF_SPEED = 0.5;
const QUARTER_SPEED = 0.25;

const TRAP_START = 0;
const LEAK_START = 1;
const HOT_START = 11;

const FOLLOWS_SHOT: ShotSetup = { twist: null, ending: 'clean', temperature: null };
const UNWOUND: ShotSetup = { twist: 0, ending: 'clean', temperature: null };
const COLLAPSE: ShotSetup = { twist: null, ending: 'disruption', temperature: null };

function viewWith(...on: readonly ChapterViewId[]): ChapterView {
  return {
    magnets: on.includes('magnets'),
    plasma: on.includes('plasma'),
    fieldLines: on.includes('fieldLines'),
    particles: on.includes('particles'),
  };
}

function tagged(labels: readonly PartId[], ...extra: readonly PartId[]): Tags {
  return { labels, highlight: [...labels, ...extra] };
}

const TRAP_LOOK = {
  camera: 'hall',
  machine: 'parted',
  view: viewWith('magnets', 'plasma'),
  ...tagged(['magnets', 'plasma', 'solenoid'], 'ringCoils', 'vessel', 'wall', 'legs'),
} as const satisfies Preset;

const HOT_LOOK = {
  camera: 'inside',
  machine: 'closed',
  view: viewWith('plasma'),
  ...tagged(['plasma', 'legs', 'wall']),
} as const satisfies Preset;

const MEETING_LOOK = {
  camera: 'meetingClose',
  machine: 'half',
  view: viewWith('magnets', 'plasma', 'particles'),
  ...tagged(['helium', 'neutron', 'wall', 'magnets'], 'vessel', 'plasma'),
} as const satisfies Preset;

export const PRESETS: Readonly<Record<PresetId, Preset>> = {
  trap: { ...TRAP_LOOK, speed: SPEED_RANGE.default, startAt: TRAP_START, setup: FOLLOWS_SHOT },
  leak: {
    camera: 'trapGlass',
    machine: 'closed',
    view: viewWith('fieldLines', 'particles'),
    speed: QUARTER_SPEED,
    startAt: LEAK_START,
    setup: UNWOUND,
    ...tagged(['ion', 'electron', 'fieldLine'], 'wall'),
  },
  current: {
    camera: 'column',
    machine: 'parted',
    view: viewWith('magnets', 'plasma', 'fieldLines'),
    speed: THREE_QUARTER_SPEED,
    startAt: MOMENTS.currentStarts,
    setup: FOLLOWS_SHOT,
    ...tagged(['solenoid', 'plasma', 'fieldLine']),
  },
  hot: { ...HOT_LOOK, speed: HALF_SPEED, startAt: HOT_START, setup: FOLLOWS_SHOT },
  meeting: {
    ...MEETING_LOOK,
    speed: QUARTER_SPEED,
    startAt: MOMENTS.fullPower,
    setup: FOLLOWS_SHOT,
  },
  slip: {
    camera: 'section',
    variant: 'side',
    machine: 'half',
    view: viewWith('magnets', 'plasma'),
    speed: HALF_SPEED,
    startAt: REPLAY_END_FROM,
    setup: COLLAPSE,
    ...tagged(['plasma', 'wall', 'vessel'], 'legs', 'magnets'),
  },
  closedView: {
    camera: 'hall',
    machine: 'closed',
    view: viewWith('magnets'),
    ...tagged(['cryostat', 'ports']),
  },
  partedView: TRAP_LOOK,
  insideView: HOT_LOOK,
  sectionView: {
    camera: 'section',
    machine: 'half',
    view: viewWith('magnets', 'plasma'),
    ...tagged(['magnets', 'vessel', 'wall', 'solenoid'], 'plasma'),
  },
  meetingView: MEETING_LOOK,
};

export const FRAMING_PRESETS: Readonly<Record<FramingId, PresetId>> = {
  closed: 'closedView',
  parted: 'partedView',
  inside: 'insideView',
  section: 'sectionView',
  meeting: 'meetingView',
};

export function isChipPreset(preset: PresetId): boolean {
  return PRESETS[preset].setup === undefined;
}
