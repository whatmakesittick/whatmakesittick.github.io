import type { ScenePreset } from '@core/scene/presetBinder';
import { PART_IDS } from '../ids';
import type {
  CameraView,
  FramingId,
  LookId,
  PartId,
  PresetId,
  RunChoices,
  ViewId,
  ViewOptions,
} from '../ids';
import { SPEED_RANGE } from '../model/playback';

type ChapterViewId = Exclude<ViewId, 'labels'>;

export type ChapterView = Pick<ViewOptions, ChapterViewId>;

export interface Preset extends ScenePreset<PartId, CameraView> {
  view: ChapterView;
  look?: LookId;
  setup?: RunChoices;
}

type Tags = Pick<Preset, 'labels' | 'highlight'>;

const HALF_SPEED = 0.5;
const SITE_SPEED = 0.4;
const QUARTER_SPEED = 0.25;

const START = { flask: 0, wall: 21, box: 17, shine: 1, down: 46.5, swap: 75.5 } as const;

const FOLLOWS_STORY: RunChoices = { radiatorTemperature: null, turning: 'story' };
const TURNS_WITH_LIGHT: RunChoices = { radiatorTemperature: null, turning: 'on' };

const CLOSED: ChapterView = { walls: true, coolant: false };
const OPENED: ChapterView = { walls: false, coolant: true };

const STATION_PARTS: readonly PartId[] = ['modules', 'truss'];
const RADIATORS: readonly PartId[] = ['radiatorsA', 'radiatorsB'];

function photograph(...labels: readonly PartId[]): Tags {
  return { labels, highlight: PART_IDS };
}

function focus(labels: readonly PartId[], ...extra: readonly PartId[]): Tags {
  return { labels, highlight: [...new Set([...labels, ...STATION_PARTS, ...extra])] };
}

const WALL_LOOK = {
  camera: 'wall',
  look: 'normal',
  view: OPENED,
  ...focus(['coldPlate', 'waterLoop', 'rack', 'exchangerA', 'exchangerB', 'loopB'], 'loopA'),
} as const satisfies Preset;

const BOX_LOOK = {
  camera: 'box',
  look: 'normal',
  view: OPENED,
  ...focus(
    ['pump', 'tank', 'valve', 'bypass'],
    'pumpModule',
    'sparePump',
    'fluidLines',
    'jumperBox',
    'loopB',
    'arm',
    'walkers',
  ),
} as const satisfies Preset;

const LOOPS_LOOK = {
  camera: 'loops',
  look: 'infrared',
  view: OPENED,
  ...focus(['loopA', 'loopB', 'modules'], ...RADIATORS),
} as const satisfies Preset;

const SITE_LOOK = {
  camera: 'site',
  look: 'normal',
  view: CLOSED,
  ...photograph('pumpModule', 'sparePump', 'jumperBox', 'fluidLines', 'arm'),
} as const satisfies Preset;

export const PRESETS: Readonly<Record<PresetId, Preset>> = {
  flask: {
    camera: 'station',
    look: 'normal',
    view: CLOSED,
    speed: SPEED_RANGE.default,
    startAt: START.flask,
    setup: FOLLOWS_STORY,
    ...photograph('solarWings', 'radiatorsB', 'modules', 'pumpModule'),
  },
  wall: { ...WALL_LOOK, speed: QUARTER_SPEED, startAt: START.wall, setup: FOLLOWS_STORY },
  box: { ...BOX_LOOK, speed: QUARTER_SPEED, startAt: START.box, setup: FOLLOWS_STORY },
  shine: {
    camera: 'wings',
    look: 'infrared',
    view: CLOSED,
    speed: HALF_SPEED,
    startAt: START.shine,
    setup: TURNS_WITH_LIGHT,
    ...photograph('radiatorsA', 'radiatorsB', 'joint'),
  },
  down: { ...LOOPS_LOOK, speed: HALF_SPEED, startAt: START.down, setup: FOLLOWS_STORY },
  swap: { ...SITE_LOOK, speed: SITE_SPEED, startAt: START.swap, setup: FOLLOWS_STORY },
  stationView: {
    camera: 'station',
    view: CLOSED,
    ...photograph('pumpModule', 'radiatorsA', 'radiatorsB', 'modules'),
  },
  wallView: WALL_LOOK,
  boxView: BOX_LOOK,
  loopsView: LOOPS_LOOK,
  siteView: SITE_LOOK,
};

export const FRAMING_PRESETS: Readonly<Record<FramingId, PresetId>> = {
  station: 'stationView',
  wall: 'wallView',
  box: 'boxView',
  loops: 'loopsView',
  site: 'siteView',
};

export function isChipPreset(preset: PresetId): boolean {
  return PRESETS[preset].setup === undefined;
}
