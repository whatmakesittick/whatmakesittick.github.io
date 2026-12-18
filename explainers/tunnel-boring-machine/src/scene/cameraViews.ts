import { Box3, Vector3 } from 'three';
import type { CameraDistance, FollowMode } from '@core/scene/camera';
import type { CustomView, Direction, FramedView, ViewSpec } from '@core/scene/cameraViews';
import { frameBox } from '@core/scene/frameBox';
import type { CameraPose } from '@core/scene/frameBox';
import type { FramingSlopes } from '@core/scene/lens';
import { CAMERA_VIEW_IDS } from '../ids';
import type { CameraView, RegionId, RunReading } from '../ids';
import { isShaftView, regionBox } from '../model';
import type { FrameContext } from '../model';
import { SHAFT_SHOWN_M } from './parts/shaft';
import { lowShaftPose, topShaftPose } from './shaftFraming';
import { TAIL_DIRECTION, tailPose } from './tailFraming';

export type ShaftView = Extract<CameraView, 'shaftLow' | 'shaftTop'>;

export interface ViewLook {
  region: RegionId;
  direction: Direction;
  margin: number;
  distance: Required<CameraDistance>;
}

export type ShaftPoser = (view: ShaftView, slopes: FramingSlopes) => CameraPose | null;

const FOLLOW_MODE: FollowMode = 'position';
const FAR_FALLBACK: CameraView = 'sectionSide';
const NEAR_SHAFT_VIEWS: readonly CameraView[] = ['shaftLow', 'shaftTop', 'behindHead'];
const BACK_OFF_SHARE = 0.5;

export const VIEW_LOOKS: Readonly<Record<CameraView, ViewLook>> = {
  faceFront: {
    region: 'head',
    direction: [0.85, 0.4, 1],
    margin: 1.15,
    distance: { min: 10, max: 160 },
  },
  sectionSide: {
    region: 'column',
    direction: [1, 0.3, 0.3],
    margin: 1.06,
    distance: { min: 15, max: 400 },
  },
  jacksClose: {
    region: 'jacks',
    direction: [1, 0.25, 0.45],
    margin: 1.1,
    distance: { min: 4, max: 60 },
  },
  ringBuild: {
    region: 'ring',
    direction: [1, 0.45, -0.55],
    margin: 1.1,
    distance: { min: 6, max: 80 },
  },
  tailCut: {
    region: 'tailSeal',
    direction: TAIL_DIRECTION,
    margin: 1,
    distance: { min: 3, max: 60 },
  },
  shaftLow: {
    region: 'portal',
    direction: [0.1, 0.25, 1],
    margin: 1.05,
    distance: { min: 12, max: 90 },
  },
  longSection: {
    region: 'long',
    direction: [1, 0.25, 0.08],
    margin: 0.95,
    distance: { min: 60, max: 700 },
  },
  shaftTop: {
    region: 'portal',
    direction: [0.12, 0.92, 1],
    margin: 1.04,
    distance: { min: 20, max: 110 },
  },
  behindHead: {
    region: 'breach',
    direction: [1, 0.3, -0.75],
    margin: 1.05,
    distance: { min: 15, max: 120 },
  },
};

export function isShaft(view: CameraView): view is ShaftView {
  return isShaftView(view);
}

export function canTween(from: CameraView | null, to: CameraView): boolean {
  return from !== null && isShaftView(from) === isShaftView(to);
}

export function shownView(view: CameraView, distance: number): CameraView {
  return NEAR_SHAFT_VIEWS.includes(view) && distance > SHAFT_SHOWN_M ? FAR_FALLBACK : view;
}

export function shaftAnchorZ(distance: number): number {
  return distance - BACK_OFF_SHARE * Math.min(distance, 0);
}

export function frameOf(run: RunReading): FrameContext {
  const top = run.surface.waterY ?? run.surface.groundY;
  return { distance: run.distance, surfaceTop: top - run.axisY };
}

export function lookBox(look: ViewLook, frame: FrameContext): Box3 {
  const { min, max } = regionBox(look.region, frame);
  return new Box3(new Vector3(...min), new Vector3(...max));
}

export function lookPose(look: ViewLook, frame: FrameContext, slopes: FramingSlopes): CameraPose {
  const direction = new Vector3(...look.direction).normalize();
  return frameBox(lookBox(look, frame), direction, slopes, look.margin);
}

export function shaftPose(view: ShaftView, frame: FrameContext, slopes: FramingSlopes): CameraPose {
  const anchorZ = shaftAnchorZ(frame.distance);
  return view === 'shaftLow' ? lowShaftPose(anchorZ, slopes) : topShaftPose(anchorZ, slopes);
}

function framedView({ region, direction, margin, distance }: ViewLook): FramedView<RegionId> {
  return { region, direction, margin, distance };
}

function followedView(view: ShaftView, poser: ShaftPoser): CustomView {
  return {
    pose: (slopes) => poser(view, slopes),
    follow: FOLLOW_MODE,
    distance: VIEW_LOOKS[view].distance,
  };
}

const TAIL_VIEW: CustomView = { pose: tailPose, distance: VIEW_LOOKS.tailCut.distance };

function viewSpec(view: CameraView, poser: ShaftPoser): ViewSpec<RegionId> {
  if (isShaft(view)) return followedView(view, poser);
  return view === 'tailCut' ? TAIL_VIEW : framedView(VIEW_LOOKS[view]);
}

export function cameraViews(poser: ShaftPoser): Record<CameraView, ViewSpec<RegionId>> {
  return Object.fromEntries(CAMERA_VIEW_IDS.map((view) => [view, viewSpec(view, poser)])) as Record<
    CameraView,
    ViewSpec<RegionId>
  >;
}
