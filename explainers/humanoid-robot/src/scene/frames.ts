import { Box3, Vector3 } from 'three';
import { SEGMENT_IDS } from '../ids';
import type {
  AnchorId,
  FitReading,
  Point,
  Quat,
  RegionId,
  RobotReading,
  SegmentTransform,
  SkeletonTransforms,
} from '../ids';
import { FIXTURE, PART_ROD_EYE, PART_UPPER_EYE } from '../model/layout';
import { upperPinWorld } from '../model/partPath';
import { FOOT, GRASP_POINT, SEGMENT_ENDS, localToWorld } from '../model/skeleton';

export interface AnchorFrame {
  readonly position: Point;
  readonly quaternion: Quat;
}

const VISOR: Point = [0, 0.1, 0.07];
const FOREARM_MIDDLE: Point = [0, SEGMENT_ENDS.rightForearm[1] / 2, 0];
const IDENTITY: Quat = [0, 0, 0, 1];
const BODY_MARGIN_M = 0.12;
const LIMB_MARGIN_M = 0.06;
const BAY_MARGIN_M = 0.08;
const AWAKENING_MARGIN_M = 0.1;
const KNEE_REGION_SIZE: Point = [0.28, 0.42, 0.28];
const KNEE_REGION_ABOVE_KNEE: Point = [0, -0.22, -0.04];
const HELD_PLACES: ReadonlySet<FitReading['place']> = new Set(['hand', 'path']);
const HALF = 0.5;

function frameOf({ position, quaternion }: SegmentTransform): AnchorFrame {
  return { position, quaternion };
}

function pointOn(transform: SegmentTransform, local: Point): AnchorFrame {
  return { position: localToWorld(transform, local), quaternion: transform.quaternion };
}

function midpoint(a: Point, b: Point): Point {
  return [(a[0] + b[0]) * HALF, (a[1] + b[1]) * HALF, (a[2] + b[2]) * HALF];
}

function feetPoint(skeleton: SkeletonTransforms): Point {
  const [x, , z] = midpoint(skeleton.rightFoot.position, skeleton.leftFoot.position);
  return [x, 0, z];
}

export function anchorFrames({
  skeleton,
  unfinished,
}: RobotReading): Record<AnchorId, AnchorFrame> {
  return {
    robot: frameOf(skeleton.pelvis),
    head: pointOn(skeleton.head, VISOR),
    rightKnee: pointOn(skeleton.rightThigh, KNEE_REGION_ABOVE_KNEE),
    rightForearm: pointOn(skeleton.rightForearm, FOREARM_MIDDLE),
    rightHand: pointOn(skeleton.rightHand, GRASP_POINT.right),
    feet: { position: feetPoint(skeleton), quaternion: IDENTITY },
    bay: { position: upperPinWorld(), quaternion: unfinished.skeleton.rightThigh.quaternion },
    unfinished: frameOf(unfinished.skeleton.pelvis),
    unfinishedHead: pointOn(unfinished.skeleton.head, VISOR),
  };
}

function boxAround(points: readonly Point[], margin: number): Box3 {
  return new Box3()
    .setFromPoints(points.map((point) => new Vector3(...point)))
    .expandByScalar(margin);
}

function bodyPoints(skeleton: SkeletonTransforms): Point[] {
  return SEGMENT_IDS.flatMap((id) => [
    skeleton[id].position,
    localToWorld(skeleton[id], SEGMENT_ENDS[id]),
  ]);
}

function soles(skeleton: SkeletonTransforms): Point[] {
  return (['rightFoot', 'leftFoot'] as const).flatMap((id) => [
    localToWorld(skeleton[id], [0, FOOT.soleY, FOOT.heelZ]),
    localToWorld(skeleton[id], [0, FOOT.soleY, FOOT.toeTipZ]),
    skeleton[id].position,
  ]);
}

function partPoints(fit: FitReading): Point[] {
  if (!HELD_PLACES.has(fit.place)) return [];
  return [PART_UPPER_EYE, PART_ROD_EYE].map((eye) => localToWorld(fit.part, eye));
}

function fixturePoints(): Point[] {
  const { postX, postZ, postHeight, plateDepth, plateWidth } = FIXTURE;
  const plateX = plateWidth * HALF;
  const plateZ = plateDepth * HALF;
  return [
    [-postX, postHeight, postZ],
    [postX, postHeight, postZ],
    [-plateX, 0, postZ - plateZ],
    [plateX, 0, postZ + plateZ],
  ];
}

function kneeRegion(skeleton: SkeletonTransforms): Box3 {
  const centre = new Vector3(...localToWorld(skeleton.rightThigh, KNEE_REGION_ABOVE_KNEE));
  return new Box3().setFromCenterAndSize(centre, new Vector3(...KNEE_REGION_SIZE));
}

function forearmRegion(reading: RobotReading): Box3 {
  const { skeleton } = reading;
  return boxAround(
    [
      skeleton.rightForearm.position,
      skeleton.rightHand.position,
      localToWorld(skeleton.rightMiddle3, SEGMENT_ENDS.rightMiddle3),
      ...partPoints(reading.fit),
    ],
    LIMB_MARGIN_M,
  );
}

function landing({ place, part }: FitReading): Point[] {
  return HELD_PLACES.has(place) ? [] : [[part.position[0], 0, part.position[2]]];
}

function bayRegion({ skeleton, unfinished, fit }: RobotReading): Box3 {
  const thigh = unfinished.skeleton.rightThigh;
  return boxAround(
    [
      thigh.position,
      localToWorld(thigh, SEGMENT_ENDS.rightThigh),
      upperPinWorld(),
      localToWorld(skeleton.rightHand, GRASP_POINT.right),
      ...landing(fit),
    ],
    BAY_MARGIN_M,
  );
}

function awakeningRegion({ skeleton, unfinished }: RobotReading): Box3 {
  const theirs = unfinished.skeleton;
  return boxAround(
    [
      localToWorld(theirs.head, SEGMENT_ENDS.head),
      theirs.rightFoot.position,
      skeleton.chest.position,
      localToWorld(skeleton.head, SEGMENT_ENDS.head),
    ],
    AWAKENING_MARGIN_M,
  );
}

export function regionBox(id: RegionId, reading: RobotReading): Box3 {
  const { skeleton, unfinished } = reading;
  if (id === 'robot') return boxAround(bodyPoints(skeleton), BODY_MARGIN_M);
  if (id === 'rightKnee') return kneeRegion(skeleton);
  if (id === 'feet') return boxAround(soles(skeleton), LIMB_MARGIN_M);
  if (id === 'rightForearm') return forearmRegion(reading);
  if (id === 'bay') return bayRegion(reading);
  if (id === 'unfinished') {
    return boxAround([...bodyPoints(unfinished.skeleton), ...fixturePoints()], BODY_MARGIN_M);
  }
  return awakeningRegion(reading);
}
