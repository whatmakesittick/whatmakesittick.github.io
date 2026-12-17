import type {
  AnchorId,
  BoxSpec,
  CameraView,
  CutId,
  Point,
  RegionId,
  SegmentKind,
  SegmentPose,
} from '../ids';
import { JACK_PAIRS, RING, SHIELD_LENGTH_M } from './constants';
import { SURFACE, axisYAt } from './route';

export const HEAD = {
  diameter: 15.4,
  plateZ: [-0.3, -1.2],
  rimBackZ: -1.8,
  mainArms: 6,
  auxiliaryArms: 6,
  largeOpenings: 12,
  smallOpenings: 12,
  openShare: 0.29,
  tools: {
    mainScrapers: 192,
    auxiliaryScrapers: 72,
    frontDiscs: 42,
    gaugeDiscs: 12,
    copyCutters: 2,
  },
} as const;

export const CHAMBERS = {
  excavation: [-1.8, -3.2],
  working: [-3.2, -4.6],
  submergedWallZ: -3.2,
  wallOpeningBelowY: -5.5,
  slurryLevelY: 0.8,
  bulkheadZ: -4.6,
} as const;

export const DRIVE = { z: -5.5, radius: 3.2, motors: 15 } as const;

export const SHIELD = {
  outerDiameter: 15.35,
  thickness: 0.1,
  frontZ: -0.6,
  sections: { front: [-0.6, -5.5], middle: [-5.5, -11], tail: [-11, -SHIELD_LENGTH_M] },
  thrustRingZ: -10.2,
} as const;

export const JACK_STROKE = { start: 1.2, end: 3.2, retracted: 0.1, held: 2.2 } as const;
const JACK_STEP_DEG = 360 / JACK_PAIRS;
export const JACK_LAYOUT = {
  radius: 7.15,
  firstDeg: JACK_STEP_DEG / 2,
  stepDeg: JACK_STEP_DEG,
} as const;

export const RING_FRONT_Z = SHIELD.thrustRingZ - JACK_STROKE.start;
export const RING_BUILD_Z = RING_FRONT_Z - RING.width / 2;
export const RING_MID_RADIUS = (RING.outer + RING.inner) / 4;
export const BUILD_START_S = 30;

export interface SegmentSpec {
  azimuthDeg: number;
  spanDeg: number;
  kind: SegmentKind;
  massT: number;
}

const KEY_SPAN_DEG = 12;
const KEY_AZIMUTH_DEG = 24;
const PIECE_SPAN_DEG = (360 - KEY_SPAN_DEG) / (RING.segments - 1);
const AROUND_ORDER = [3, 4, 2, 5, 1, 6, 0, 7, 8] as const;
const ADJACENT = new Set([0, RING.segments - 2]);
export const KEY_TAPER_DEG = 4;
export const KEY_INDEX = RING.segments - 1;

function pieceAzimuth(around: number): number {
  return (KEY_AZIMUTH_DEG + KEY_SPAN_DEG / 2 + PIECE_SPAN_DEG * (around + 0.5)) % 360;
}

function pieceMass(spanDeg: number): number {
  return (RING.massT * spanDeg) / 360;
}

export const SEGMENTS: readonly SegmentSpec[] = [
  ...AROUND_ORDER.map((around) => ({
    azimuthDeg: pieceAzimuth(around),
    spanDeg: PIECE_SPAN_DEG,
    kind: (ADJACENT.has(around) ? 'adjacent' : 'standard') as SegmentKind,
    massT: pieceMass(PIECE_SPAN_DEG),
  })),
  {
    azimuthDeg: KEY_AZIMUTH_DEG,
    spanDeg: KEY_SPAN_DEG,
    kind: 'key',
    massT: pieceMass(KEY_SPAN_DEG),
  },
];

export function jackAzimuthDeg(pair: number): number {
  return JACK_LAYOUT.firstDeg + JACK_LAYOUT.stepDeg * pair;
}

function angleGap(a: number, b: number): number {
  return Math.abs(((((a - b) % 360) + 540) % 360) - 180);
}

export function jackPairsFor(index: number): readonly number[] {
  const { azimuthDeg, spanDeg } = SEGMENTS[index];
  return Array.from({ length: JACK_PAIRS }, (_, pair) => pair).filter(
    (pair) => angleGap(jackAzimuthDeg(pair), azimuthDeg) < spanDeg / 2,
  );
}

export function segmentCentre(pose: SegmentPose): Point {
  const radius = RING_MID_RADIUS - pose.radial;
  return [Math.sin(pose.azimuth) * radius, Math.cos(pose.azimuth) * radius, pose.z + pose.axial];
}

export const TAIL_SEAL = {
  brushRows: 3,
  plateBrushes: 1,
  z: [-14, -15.7],
  groutPoints: 6,
  groutZ: -SHIELD_LENGTH_M,
} as const;

export const BACKUP = {
  bridge: [-SHIELD_LENGTH_M, -40],
  gantryLength: 22,
  gantries: 4,
  end: -128,
  pipeDiameter: 0.5,
  lampSpacing: 6,
} as const;

export const NEAR_RINGS = 12;
export const WORLD_EXTENT = { behind: 1200, ahead: 1200, width: 600, depth: 300 } as const;

export const SHAFT = {
  halfWidth: 11,
  length: 18,
  floorY: -8.5,
  wallThickness: 1,
  pourJointM: 3,
  cradleHeight: 0.6,
} as const;
export const SHAFT_AXIS_Y = axisYAt(0);
export const SHAFT_GROUND_Y = SURFACE.landY - SHAFT_AXIS_Y;
export const PORTAL = {
  diameter: 15.7,
  flangeWidth: 0.5,
  flangeProud: 0.15,
  plugRecess: 0.5,
} as const;
export const PLATFORM = {
  floorY: -4.5,
  minX: 8.6,
  maxX: 11,
  fromPortal: [1, 9],
  fenceHeight: 1.1,
} as const;
export const STRENGTHENED = { fromD: 10, toD: 0, halfWidth: 12, halfHeight: 12 } as const;
export const RIVER_SHAFT = { distance: 1875, diameter: 24, bottomY: -53.1 } as const;

export const CUT = { x: 0, floorY: -4.5, faceZ: 0.05, faceFloorY: -9.5 } as const;
export const CUT_BY_VIEW: Readonly<Record<CameraView, CutId>> = {
  faceFront: 'face',
  sectionSide: 'section',
  jacksClose: 'section',
  ringBuild: 'section',
  tailCut: 'section',
  shaftLow: 'none',
  longSection: 'section',
  shaftTop: 'none',
  behindHead: 'section',
};

export const PERSON_HEIGHT_M = 1.75;
export const PERSON_POSE_IDS = ['stand', 'walk', 'bend', 'lean'] as const;
export type PersonPose = (typeof PERSON_POSE_IDS)[number];

export interface PersonSpot {
  frame: 'machine' | 'portal';
  position: Point;
  facingDeg: number;
  pose: PersonPose;
  shown?: readonly [number, number];
}

export const FACE_CHECK_SPOT: PersonSpot = {
  frame: 'machine',
  position: [-2.5, -7, -2.5],
  facingDeg: 0,
  pose: 'bend',
  shown: [105.5, 108.5],
};

export const PEOPLE_SPOTS: readonly PersonSpot[] = [
  { frame: 'machine', position: [-4, -6, -17], facingDeg: 20, pose: 'stand' },
  { frame: 'machine', position: [3.5, -6, -18], facingDeg: -30, pose: 'lean' },
  { frame: 'machine', position: [-4, -3, -28], facingDeg: 160, pose: 'walk' },
  { frame: 'machine', position: [2.5, -3, -34], facingDeg: 0, pose: 'stand' },
  { frame: 'machine', position: [-3, -2, -45], facingDeg: 90, pose: 'stand' },
  { frame: 'machine', position: [-5.2, -6.2, -30], facingDeg: 180, pose: 'walk' },
  { frame: 'machine', position: [-5.2, -6.2, -48], facingDeg: 0, pose: 'bend' },
  { frame: 'portal', position: [9.2, PLATFORM.floorY, 3], facingDeg: -120, pose: 'lean' },
  { frame: 'portal', position: [10, PLATFORM.floorY, 5.5], facingDeg: -110, pose: 'stand' },
  { frame: 'portal', position: [9.4, PLATFORM.floorY, 7.5], facingDeg: -100, pose: 'stand' },
  {
    frame: 'portal',
    position: [-6, SHAFT_GROUND_Y, SHAFT.length + 1.5],
    facingDeg: 180,
    pose: 'lean',
  },
  FACE_CHECK_SPOT,
];

export interface FrameContext {
  distance: number;
  surfaceTop: number;
}

function box(min: Point, max: Point): BoxSpec {
  return { min, max };
}

export function regionBox(id: RegionId, { distance, surfaceTop }: FrameContext): BoxSpec {
  const regions: Record<RegionId, () => BoxSpec> = {
    head: () => box([-8, -8, -2], [8, 8, 0.5]),
    column: () => box([-1, -9, -16], [1, surfaceTop, 16]),
    jacks: () => box([-8, -8, -14], [8, 8, -9.5]),
    ring: () => box([-8, -8, -14], [8, 8, -10.4]),
    tailSeal: () => box([-0.5, 6.3, -17.5], [0.5, 8.7, -12.5]),
    long: () => box([-2, -9, -140], [2, surfaceTop, 20]),
    portal: () => box([-9, SHAFT.floorY, distance - 1], [9, 9, distance + 6]),
    shaft: () =>
      box(
        [-SHAFT.halfWidth, SHAFT.floorY, distance],
        [SHAFT.halfWidth, SHAFT_GROUND_Y, distance + SHAFT.length],
      ),
    breach: () => box([-9, -9, -16], [9, 10, Math.max(distance, 0) + 8]),
  };
  return regions[id]();
}

export function anchorPoint(id: Exclude<AnchorId, 'key'>, distance: number): Point {
  const points: Record<Exclude<AnchorId, 'key'>, Point> = {
    head: [0, 0, (HEAD.plateZ[0] + HEAD.plateZ[1]) / 2],
    jacks: [0, JACK_LAYOUT.radius, -11],
    erector: [0, 0, RING_BUILD_Z],
    tail: [0, 7.55, -15],
    portal: [0, 0, distance],
    shaftFloor: [0, SHAFT.floorY, distance + SHAFT.length / 2],
  };
  return points[id];
}
