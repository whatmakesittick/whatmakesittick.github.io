import type { ScenePreset } from '@core/scene/presetBinder';
import type { CameraView, PartId, PresetId, ViewOptions, VolcanoInputs } from '../ids';
import { OPENING, unitOf } from '../model';
import { VIEW_LABELS } from './viewLabels';

export type ChapterView = Omit<ViewOptions, 'labels'>;
export type ChapterSetup = Omit<VolcanoInputs, 'preset' | 'view'>;

export interface Preset extends ScenePreset<PartId, CameraView> {
  readonly view: ChapterView;
  readonly speed: number;
  readonly setup: ChapterSetup;
}

const FULL_SPEED = 1;
const HALF_SPEED = 0.5;
const SHORTLY_BEFORE_THE_STOP = 85;

const WITH_THE_LIFT: ChapterView = { ground: true, cloud: true };
const TRUE_GROUND: ChapterView = { ground: false, cloud: true };

const CUT_OPEN: ChapterSetup = {
  look: 'cut',
  watch: OPENING.watch,
  depthM: OPENING.depthM,
  launchMs: OPENING.launchMs,
  tower: OPENING.tower,
  wind: OPENING.wind,
  piece: OPENING.piece,
  volcano: OPENING.volcano,
};
const CLOSED: ChapterSetup = { ...CUT_OPEN, look: 'whole' };

function seenFrom(camera: CameraView): Pick<Preset, 'camera' | 'labels' | 'highlight'> {
  return { camera, labels: VIEW_LABELS[camera].wide, highlight: [] };
}

export const PRESETS: Readonly<Record<PresetId, Preset>> = {
  reservoir: {
    ...seenFrom('depths'),
    speed: FULL_SPEED,
    startAt: unitOf('dusk'),
    setup: CUT_OPEN,
    view: WITH_THE_LIFT,
  },
  gas: {
    ...seenFrom('pipe'),
    speed: HALF_SPEED,
    pauseAt: unitOf('peak'),
    setup: CUT_OPEN,
    view: TRUE_GROUND,
  },
  height: {
    ...seenFrom('fountain'),
    speed: HALF_SPEED,
    pauseAt: unitOf('southTop'),
    setup: CLOSED,
    view: TRUE_GROUND,
  },
  fallout: {
    ...seenFrom('downwindSw'),
    speed: HALF_SPEED,
    pauseAt: unitOf('peak'),
    setup: CLOSED,
    view: TRUE_GROUND,
  },
  forecast: {
    ...seenFrom('upper'),
    speed: FULL_SPEED,
    startAt: SHORTLY_BEFORE_THE_STOP,
    setup: CUT_OPEN,
    view: WITH_THE_LIFT,
  },
  others: {
    ...seenFrom('helens'),
    speed: FULL_SPEED,
    pauseAt: unitOf('dusk'),
    setup: { ...CLOSED, volcano: 'helens' },
    view: TRUE_GROUND,
  },
};
