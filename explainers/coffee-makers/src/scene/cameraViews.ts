import type { Direction, FramedView } from '@core/scene/cameraViews';
import type { CameraView, MachineId } from '../ids';

export type ViewRegion = 'counter' | 'cups' | 'machine' | 'bed';

const BED_DISTANCE_M = { min: 0.08, max: 0.8 } as const;
const CUP_DISTANCE_M = { min: 0.08, max: 0.9 } as const;

const COUNTER_DIRECTION: Direction = [0.3, 0.45, 1];

const MACHINE_DIRECTIONS: Readonly<Record<MachineId, Direction>> = {
  moka: [0.2, 0.3, 1],
  drip: [-0.2, 0.25, 1],
  espresso: [0.2, 0.25, 1],
};

const BED_DIRECTIONS: Readonly<Record<MachineId, Direction>> = {
  moka: [0.25, 0.35, 1],
  drip: [-0.2, 0.4, 1],
  espresso: [0.25, 0.2, 1],
};

const CUP_DIRECTIONS: Readonly<Record<MachineId, Direction>> = {
  moka: [0.25, 0.45, 1],
  drip: [-0.25, 0.3, 1],
  espresso: [-0.2, 0.3, 1],
};

export const CAMERA_VIEWS: Readonly<Record<CameraView, FramedView<ViewRegion>>> = {
  counter: { region: 'counter', direction: COUNTER_DIRECTION, margin: 1.05 },
  machine: { region: 'machine', direction: MACHINE_DIRECTIONS, margin: 1.1 },
  bed: { region: 'bed', direction: BED_DIRECTIONS, margin: 1.25, distance: BED_DISTANCE_M },
  cups: { region: 'cups', direction: CUP_DIRECTIONS, margin: 1.35, distance: CUP_DISTANCE_M },
};
