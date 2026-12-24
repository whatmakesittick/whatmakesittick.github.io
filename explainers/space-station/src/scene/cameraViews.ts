import { Vector3 } from 'three';
import type { Box3 } from 'three';
import { toRadians } from '@core/math';
import type { Direction } from '@core/scene/cameraViews';
import { frameBox } from '@core/scene/frameBox';
import type { CameraPose } from '@core/scene/frameBox';
import type { FramingSlopes } from '@core/scene/lens';
import { regionFromSpec } from '@core/scene/regions';
import type { RegionSpec } from '@core/scene/regions';
import type { CameraView } from '../ids';
import { BIG_RADIATOR, KIBO_PLATFORM, MODULES, REGION_BOXES, sideSign, toScene } from '../model';
import type { ModuleId, ScenePoint, Side } from '../model';

export type Screen = 'desktop' | 'phone';

type WideView = 'station' | 'wings' | 'loops';
type CloseView = Exclude<CameraView, WideView>;

interface WideShot {
  readonly direction: Direction;
  readonly margin: Readonly<Record<Screen, number>>;
  readonly outline: readonly ScenePoint[];
}

const UP = new Vector3(0, 1, 0);

const FLAT = [0] as const;
const WHOLE_TURN = [-36, -18, 0, 30, 60, 90, 105] as const;
const EVENING_TURN = [0, 30, 60, 90, 101] as const;

export function packOutline(side: Side, joints: readonly number[]): ScenePoint[] {
  const { axis, root, length, width, gap, perSide, packY } = BIG_RADIATOR;
  const [hinge, height] = toScene(axis);
  const half = (perSide * width + (perSide - 1) * gap) / 2;
  const edges = [-half, half].map((across) => sideSign(side) * packY + across);
  const ends = joints.map((joint) => ({ reach: root + length, joint: toRadians(joint) }));
  const reaches = [{ reach: Number(root), joint: 0 }, ...ends];
  return reaches.flatMap(({ reach, joint }) =>
    edges.map((z): ScenePoint => [
      hinge - Math.cos(joint) * reach,
      height + Math.sin(joint) * reach,
      z,
    ]),
  );
}

function moduleEnds(ids: readonly ModuleId[]): ScenePoint[] {
  return ids.flatMap((id) => [toScene(MODULES[id].from), toScene(MODULES[id].to)]);
}

export const WIDE_SHOTS: Readonly<Record<WideView, WideShot>> = {
  station: {
    direction: [-0.66, 0.5, -0.47],
    margin: { desktop: 1.12, phone: 1.4 },
    outline: [
      ...packOutline('port', FLAT),
      ...packOutline('starboard', FLAT),
      ...moduleEnds(Object.keys(MODULES) as ModuleId[]),
      toScene(KIBO_PLATFORM.centre),
    ],
  },
  wings: {
    direction: [-0.62, 0.52, -0.58],
    margin: { desktop: 1.02, phone: 1.02 },
    outline: [...packOutline('port', WHOLE_TURN), ...packOutline('starboard', WHOLE_TURN)],
  },
  loops: {
    direction: [-0.3, 0.86, -0.42],
    margin: { desktop: 1.02, phone: 1.02 },
    outline: [
      ...packOutline('port', FLAT),
      ...packOutline('starboard', EVENING_TURN),
      ...moduleEnds(['harmony', 'columbus', 'kibo']),
    ],
  },
};

const CLOSE_DIRECTIONS: Readonly<Record<CloseView, Direction>> = {
  wall: [-0.25, 0.5, -0.83],
  box: [0.8, 0.42, 0.42],
  site: [0.61, 0.71, 0.35],
};

const CLOSE_MARGINS: Readonly<Record<CloseView, number>> = {
  wall: 1,
  box: 0.8,
  site: 0.68,
};

const PHONE_REGIONS: Readonly<Partial<Record<CloseView, RegionSpec>>> = {
  wall: { x: [5.2, 8.9], y: [-6, -2.4], z: [-2.4, 0.6] },
  site: { x: [-0.5, 4.4], y: [-1.4, 1.8], z: [-11.8, -7.8] },
};

interface Reach {
  readonly distance: number;
  readonly shift: number;
}

function tightest(
  points: readonly Vector3[],
  toward: Vector3,
  along: Vector3,
  slope: number,
): Reach {
  const reach = (sign: 1 | -1) =>
    Math.max(...points.map((point) => point.dot(toward) + (sign * point.dot(along)) / slope));
  const [above, below] = [reach(1), reach(-1)];
  return { distance: (above + below) / 2, shift: ((above - below) * slope) / 2 };
}

function framePoints(
  outline: readonly ScenePoint[],
  direction: Direction,
  slopes: FramingSlopes,
  margin: number,
): CameraPose {
  const toward = new Vector3(...direction).normalize();
  const right = new Vector3().crossVectors(UP, toward).normalize();
  const up = new Vector3().crossVectors(toward, right);
  const points = outline.map((point) => new Vector3(...point));
  const across = tightest(points, toward, right, slopes.horizontal / margin);
  const upright = tightest(points, toward, up, slopes.vertical / margin);
  const target = new Vector3()
    .addScaledVector(right, across.shift)
    .addScaledVector(up, upright.shift);
  const distance = Math.max(across.distance, upright.distance);
  return { target, position: target.clone().addScaledVector(toward, distance) };
}

function regionOf(view: CloseView, screen: Screen): Box3 {
  const spec = screen === 'phone' ? PHONE_REGIONS[view] : undefined;
  return regionFromSpec(spec ?? REGION_BOXES[view]);
}

function isWide(view: CameraView): view is WideView {
  return view in WIDE_SHOTS;
}

export function viewPose(view: CameraView, screen: Screen, slopes: FramingSlopes): CameraPose {
  if (isWide(view)) {
    const { outline, direction, margin } = WIDE_SHOTS[view];
    return framePoints(outline, direction, slopes, margin[screen]);
  }
  const direction = new Vector3(...CLOSE_DIRECTIONS[view]).normalize();
  return frameBox(regionOf(view, screen), direction, slopes, CLOSE_MARGINS[view]);
}
