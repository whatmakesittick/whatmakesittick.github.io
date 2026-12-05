import type { ScenePreset } from '@core/scene/presetBinder';
import type {
  BodyId,
  CameraView,
  NoseStepId,
  OxygenSubjectId,
  PartId,
  PresetId,
  ViewOptions,
} from '../ids';
import { CHASES } from '../model/chases';
import { DEPTH_MARK_IDS } from '../model/marks';
import type { DepthMarkId } from '../model/marks';
import { PHASE_RANGES, PHASE_SECONDS, unitsAtSeconds } from '../model/timeMap';

export interface ChapterControls {
  oxygenFor: OxygenSubjectId;
  probeDepthM: number | null;
  noseStep: NoseStepId | null;
  echoRangeM: number;
  depthMark: DepthMarkId | null;
}

export interface Preset extends ScenePreset<PartId, CameraView> {
  view: Partial<ViewOptions>;
  body: BodyId;
  start: Partial<ChapterControls>;
}

export const PROBE_DEPTH_RANGE = { min: 0, max: 100, step: 1, default: 10 } as const;
export const ECHO_RANGE_M = { min: 1, max: 500, default: 100 } as const;

export const CHAPTER_CONTROL_DEFAULTS: ChapterControls = {
  oxygenFor: 'whale',
  probeDepthM: null,
  noseStep: null,
  echoRangeM: ECHO_RANGE_M.default,
  depthMark: null,
};

export { DEPTH_MARK_IDS };

const SLOW_SPEED = 1;
const HALF_SPEED = 2;
const BREATH_START_UNITS = 100;
const DARK_AFTER_DESCENT_START_S = 238;
const CLICK_AFTER_APPROACH_S = 10;
const BUZZ_LEAD_S = 5;
const ASCENT_AFTER_START_S = 240;
const NOSE_CHASE = 0;
const HUNT_CHASE = 3;
const NO_HIGHLIGHT: readonly PartId[] = [];

function view(flags: Partial<ViewOptions>): Partial<ViewOptions> {
  return { labels: true, pulses: false, ...flags };
}

export const PRESETS: Record<PresetId, Preset> = {
  breath: {
    camera: 'surface',
    speed: SLOW_SPEED,
    view: view({}),
    startAt: BREATH_START_UNITS,
    body: 'skin',
    start: {},
    labels: ['blowhole', 'calf', 'babysitter', 'lowerJaw'],
    highlight: NO_HIGHLIGHT,
  },
  descent: {
    camera: 'chase',
    speed: HALF_SPEED,
    view: view({}),
    startAt: PHASE_RANGES.descend.start,
    body: 'organs',
    start: {},
    labels: ['lungs', 'ribcage', 'flukes', 'heart'],
    highlight: ['lungs', 'ribcage'],
  },
  dark: {
    camera: 'wide',
    speed: HALF_SPEED,
    view: view({}),
    startAt: unitsAtSeconds(PHASE_SECONDS.descend.start + DARK_AFTER_DESCENT_START_S),
    body: 'skin',
    start: {},
    labels: ['flukes', 'eye'],
    highlight: NO_HIGHLIGHT,
  },
  nose: {
    camera: 'head',
    speed: SLOW_SPEED,
    view: view({ pulses: true }),
    startAt: unitsAtSeconds(CHASES[NOSE_CHASE].approachStartS + CLICK_AFTER_APPROACH_S),
    body: 'organs',
    start: { noseStep: 'lips' },
    labels: ['phonicLips', 'spermacetiOrgan', 'junk', 'airSacs', 'blowhole'],
    highlight: ['phonicLips', 'spermacetiOrgan', 'junk', 'airSacs'],
  },
  hunt: {
    camera: 'hunt',
    speed: SLOW_SPEED,
    view: view({ pulses: true }),
    startAt: unitsAtSeconds(CHASES[HUNT_CHASE].buzzStartS - BUZZ_LEAD_S),
    body: 'skin',
    start: {},
    labels: ['squid', 'lowerJaw', 'eye'],
    highlight: ['squid'],
  },
  ascent: {
    camera: 'below',
    speed: HALF_SPEED,
    view: view({}),
    startAt: unitsAtSeconds(PHASE_SECONDS.ascend.start + ASCENT_AFTER_START_S),
    body: 'skin',
    start: {},
    labels: ['flukes', 'calf', 'babysitter'],
    highlight: NO_HIGHLIGHT,
  },
};
