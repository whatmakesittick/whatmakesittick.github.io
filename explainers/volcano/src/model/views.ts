import type {
  AreaShape,
  CameraView,
  Direction,
  LookId,
  PresetId,
  RegionId,
  VolcanoInputs,
} from '../ids';
import { WATCHES, isFountaining, isWithin } from './clock';

export type Extent = readonly [min: number, max: number];
export type RegionBox = Readonly<Record<'x' | 'y' | 'z', Extent>>;

export const CAMERA = { fov: 34, near: 0.2, far: 3000, orbitDeg: 65 } as const;

export const PIPE_CLOSE_UP = { offset: [2.6, 0.2, 0.3], radius: 1.6 } as const;

export const REGIONS: Readonly<Record<RegionId, RegionBox>> = {
  depths: { x: [-6, 28], y: [-54, 6], z: [-10, 0] },
  upper: { x: [-6, 20], y: [-21, 6], z: [-6, 0] },
  pipe: { x: [-0.9, 4.4], y: [-1.9, 1.9], z: [0, 0.3] },
  throat: { x: [-3.2, 4], y: [-5, 6], z: [-2, 0] },
  fountain: { x: [-3.6, 1], y: [-1.4, 6.4], z: [-3.2, 0.8] },
  vents: { x: [-1, 1.5], y: [-0.5, 1.3], z: [-2.2, 0.7] },
  crater: { x: [-6, 24], y: [-2, 7], z: [-14, 8] },
  downwindSw: { x: [-36, 8], y: [-1, 6], z: [-8, 36] },
  downwindNe: { x: [-8, 30], y: [-1, 6], z: [-42, 8] },
  helens: { x: [-60, 60], y: [-8, 250], z: [-90, 90] },
  pinatubo: { x: [-90, 90], y: [-8, 362], z: [-140, 140] },
};

const FROM_SOUTH: Direction = [0.5, 0.3, 1];
const FROM_ABOVE: Direction = [0.35, 0.95, 0.75];

const DIRECTIONS: Readonly<Record<RegionId, Direction>> = {
  depths: FROM_SOUTH,
  upper: FROM_SOUTH,
  pipe: [0.35, 0.12, 1],
  throat: [0.5, 0.2, 1],
  fountain: [0.95, 0.14, -0.3],
  vents: [0.95, 0.35, -0.3],
  crater: [0.93, 0.22, -0.36],
  downwindSw: FROM_ABOVE,
  downwindNe: FROM_ABOVE,
  helens: [0.93, 0.1, -0.36],
  pinatubo: [0.93, 0.1, -0.36],
};

const FAR_CUT_DIRECTION: Direction = [0.45, 0.1, 0.9];
const FAR_VIEWS: readonly CameraView[] = ['helens', 'pinatubo'];

const CUT_VIEWS: Readonly<Record<PresetId, CameraView>> = {
  reservoir: 'depths',
  gas: 'pipe',
  height: 'throat',
  fallout: 'downwindSw',
  forecast: 'upper',
  others: 'upper',
};

export function viewDirection(view: CameraView, look: LookId): Direction {
  return look === 'cut' && FAR_VIEWS.includes(view) ? FAR_CUT_DIRECTION : DIRECTIONS[view];
}

export function followsPipe(view: CameraView): boolean {
  return view === 'pipe';
}

export function shapeOf(width: number, height: number): AreaShape {
  return width >= height ? 'wide' : 'tall';
}

export function watchedNow({ watch }: Pick<VolcanoInputs, 'watch'>, unit: number): boolean {
  return watch !== null && isWithin(WATCHES[watch].span, unit);
}

function watchView({ watch, look }: VolcanoInputs): CameraView {
  if (watch === 'overflow') return 'vents';
  return look === 'cut' ? 'throat' : 'fountain';
}

function cutView(preset: PresetId, unit: number): CameraView {
  const view = CUT_VIEWS[preset];
  return view === 'pipe' && !isFountaining(unit) ? 'upper' : view;
}

export function viewOf(inputs: VolcanoInputs, unit: number): CameraView {
  const { preset, look, volcano, wind } = inputs;
  if (watchedNow(inputs, unit)) return watchView(inputs);
  if (volcano !== 'kilauea') return volcano;
  if (preset === 'fallout') return wind === 'trade' ? 'downwindSw' : 'downwindNe';
  if (look === 'cut') return cutView(preset, unit);
  return preset === 'height' ? 'fountain' : 'crater';
}
