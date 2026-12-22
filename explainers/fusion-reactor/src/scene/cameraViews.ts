import { Vector3 } from 'three';
import type { Box3 } from 'three';
import { clamp } from '@core/math';
import type { CameraDistance } from '@core/scene/camera';
import type { CustomView, Direction } from '@core/scene/cameraViews';
import { frameBox } from '@core/scene/frameBox';
import type { CameraPose } from '@core/scene/frameBox';
import type { FramingSlopes } from '@core/scene/lens';
import { regionFromSpec } from '@core/scene/regions';
import type { RegionSpec } from '@core/scene/regions';
import type { ViewVariant } from '../state';
import { CAMERA_VIEW_IDS } from '../ids';
import type { CameraView, MachineId, RegionId } from '../ids';

export type Screen = 'desktop' | 'phone';

export interface Shot {
  region: RegionId | RegionSpec;
  direction: Direction;
  margin: number;
}

export interface ShotSource {
  region(id: RegionId): Box3;
  machine(): MachineId;
  variant(): string | undefined;
  screen(): Screen;
}

type ShotName = 'closed' | 'parted' | 'sectionSide' | Exclude<CameraView, 'hall' | 'inside'>;

export const MAX_POLAR_ANGLE = 0.62 * Math.PI;

const EYE: Direction = [2.28, 0.25, 0.75];
const EYE_TARGET: Direction = [0.75, 0.02, -1.9];
const EYE_REACH_M = 0.1;
const EYE_LIMITS: CameraDistance = { min: 0.05, max: EYE_REACH_M };
const INSIDE_ZOOM = 0.62;

const CLEARANCE_M = 0.15;
const LEAST_DISTANCE_M = 0.1;

const CLOSED: Shot = { region: 'hall', direction: [0.3, 0.4, 0.86], margin: 1 };
const SECTION_DIRECTION: Direction = [0.195, 0.645, 0.736];
const HALF_AND_RING: RegionSpec = { x: [-3.7, 2.3], y: [-3, 2.3], z: [-3.4, 3.8] };
const SECTION: Shot = { region: HALF_AND_RING, direction: SECTION_DIRECTION, margin: 1 };
const MEETING: RegionSpec = { x: [-0.9, 0.5], y: [-0.4, 0.4], z: [1.4, 3.2] };
const PHONE_MEETING: RegionSpec = { x: [-0.6, 0.4], y: [-0.35, 0.35], z: [1.55, 2.65] };
const BETWEEN_HALVES: RegionSpec = { x: [-4.6, 3], y: [-2.2, 2.9], z: [-2.5, 2.5] };
const PHONE_SECTION: RegionSpec = { x: [-0.4, 0], y: [-2.3, 2.3], z: [-0.4, 3.6] };

export const SHOTS: Readonly<Record<Screen, Readonly<Record<ShotName, Shot>>>> = {
  desktop: {
    closed: CLOSED,
    parted: { region: BETWEEN_HALVES, direction: [0.1, 0.3, 0.95], margin: 1 },
    trapGlass: { region: 'ring', direction: [0.07, 0.48, 0.87], margin: 1 },
    column: { region: 'column', direction: [0.12, 0.3, 0.95], margin: 1 },
    meetingClose: { region: MEETING, direction: [0.75, 0.6, 0.1], margin: 1 },
    section: SECTION,
    sectionSide: { region: 'section', direction: [0.97, 0.16, 0.18], margin: 1 },
  },
  phone: {
    closed: CLOSED,
    parted: { region: 'openRing', direction: [0.08, 0.42, 0.9], margin: 1 },
    trapGlass: { region: 'ring', direction: [0.25, 0.62, 0.74], margin: 1 },
    column: { region: 'column', direction: [0.12, 0.38, 0.92], margin: 1 },
    meetingClose: { region: PHONE_MEETING, direction: [0.6, 0.62, 0.45], margin: 1 },
    section: SECTION,
    sectionSide: { region: PHONE_SECTION, direction: [0.95, 0.24, 0.2], margin: 1 },
  },
};

const SIDE: ViewVariant = 'side';

function vector(point: Direction): Vector3 {
  return new Vector3(...point);
}

export function lensZoom(view: CameraView): number {
  return view === 'inside' ? INSIDE_ZOOM : 1;
}

export function insidePose(): CameraPose {
  const position = vector(EYE);
  const look = vector(EYE_TARGET).sub(position).normalize();
  return { position, target: position.clone().addScaledVector(look, EYE_REACH_M) };
}

function shotName(
  view: Exclude<CameraView, 'inside'>,
  machine: MachineId,
  variant?: string,
): ShotName {
  if (view === 'section' && variant === SIDE) return 'sectionSide';
  if (view !== 'hall') return view;
  return machine === 'closed' ? 'closed' : 'parted';
}

export function viewPose(
  view: CameraView,
  source: ShotSource,
  slopes: FramingSlopes,
  machine: MachineId = source.machine(),
): CameraPose {
  const screen = source.screen();
  if (view === 'inside') return insidePose();
  const { region, direction, margin } = SHOTS[screen][shotName(view, machine, source.variant())];
  const box = typeof region === 'string' ? source.region(region) : regionFromSpec(region);
  return frameBox(box, vector(direction).normalize(), slopes, margin);
}

export function cameraViews(source: ShotSource): Record<CameraView, CustomView> {
  return Object.fromEntries(
    CAMERA_VIEW_IDS.map((view): [CameraView, CustomView] => [
      view,
      {
        pose: (slopes) => viewPose(view, source, slopes),
        distance: view === 'inside' ? EYE_LIMITS : undefined,
      },
    ]),
  ) as Record<CameraView, CustomView>;
}

export function polarLimit(targetHeight: number, distance: number, floor: number): number {
  const lowest = (floor + CLEARANCE_M - targetHeight) / Math.max(distance, LEAST_DISTANCE_M);
  return Math.min(MAX_POLAR_ANGLE, Math.acos(clamp(lowest, -1, 1)));
}
