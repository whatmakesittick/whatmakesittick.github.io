import { clamp, toDegrees } from '@core/math';
import { SIDE_IDS } from '../ids';
import type { Point, SegmentId, SegmentTransform, Side, SkeletonTransforms } from '../ids';
import { FOOT, localToWorld } from '../model';

export type FloorPoint = readonly [x: number, z: number];
export type PlanPoint = readonly [x: number, y: number];

export interface FootSpot {
  side: Side;
  cx: number;
  cy: number;
  angle: number;
}

export interface FootPlan {
  centre: FloorPoint;
  feet: readonly FootSpot[];
}

const UNITS_PER_M = 200;
const HALF_WIDTH_M = 0.26;
const HALF_DEPTH_M = 0.36;
const MARK_MARGIN_M = 0.02;
const COORDINATE_PRECISION = 100;
const HEEL_CORNER_M = 0.03;
const TOE_CORNER_M = 0.035;
const HINGE_GAP_M = 0.005;

const FOOT_SEGMENTS: Readonly<Record<Side, SegmentId>> = {
  left: 'leftFoot',
  right: 'rightFoot',
};

const FOOT_MID_Z = (FOOT.heelZ + FOOT.toeTipZ) / 2;
const HALF_FOOT = round((FOOT.width / 2) * UNITS_PER_M);
const HALF_WIDTH = round(HALF_WIDTH_M * UNITS_PER_M);
const HALF_DEPTH = round(HALF_DEPTH_M * UNITS_PER_M);
const MARK_LIMIT_X = HALF_WIDTH - round(MARK_MARGIN_M * UNITS_PER_M);
const MARK_LIMIT_Y = HALF_DEPTH - round(MARK_MARGIN_M * UNITS_PER_M);

function round(value: number): number {
  return Math.round(value * COORDINATE_PRECISION) / COORDINATE_PRECISION;
}

function soleY(z: number): number {
  return round((FOOT_MID_Z - z) * UNITS_PER_M);
}

function roundedEnd(endY: number, startY: number, corner: number): string {
  const inward = Math.sign(startY - endY) * corner;
  const left = -HALF_FOOT;
  const right = HALF_FOOT;
  return [
    `M${left} ${startY}`,
    `L${left} ${round(endY + inward)}`,
    `Q${left} ${endY} ${round(left + corner)} ${endY}`,
    `L${round(right - corner)} ${endY}`,
    `Q${right} ${endY} ${right} ${round(endY + inward)}`,
    `L${right} ${startY}`,
    'Z',
  ].join(' ');
}

export const SOLE_PATH = roundedEnd(
  soleY(FOOT.heelZ),
  soleY(FOOT.toeHingeZ),
  round(HEEL_CORNER_M * UNITS_PER_M),
);

export const TOE_PATH = roundedEnd(
  soleY(FOOT.toeTipZ),
  soleY(FOOT.toeHingeZ + HINGE_GAP_M),
  round(TOE_CORNER_M * UNITS_PER_M),
);

export function planViewBox(): string {
  return `${-HALF_WIDTH} ${-HALF_DEPTH} ${2 * HALF_WIDTH} ${2 * HALF_DEPTH}`;
}

export function floorOf([x, , z]: Point): FloorPoint {
  return [x, z];
}

export function planPoint([x, z]: FloorPoint, [centreX, centreZ]: FloorPoint): PlanPoint {
  return [round((centreX - x) * UNITS_PER_M), round((centreZ - z) * UNITS_PER_M)];
}

export function markPoint(point: Point, centre: FloorPoint): PlanPoint {
  const [x, y] = planPoint(floorOf(point), centre);
  return [clamp(x, -MARK_LIMIT_X, MARK_LIMIT_X), clamp(y, -MARK_LIMIT_Y, MARK_LIMIT_Y)];
}

function soleWorld(transform: SegmentTransform, z: number): FloorPoint {
  return floorOf(localToWorld(transform, [0, FOOT.soleY, z]));
}

function footCentre(transform: SegmentTransform): FloorPoint {
  return soleWorld(transform, FOOT_MID_Z);
}

export function footAngle(transform: SegmentTransform): number {
  const [heelX, heelZ] = soleWorld(transform, FOOT.heelZ);
  const [toeX, toeZ] = soleWorld(transform, FOOT.toeTipZ);
  return round(toDegrees(Math.atan2(-(toeX - heelX), toeZ - heelZ)));
}

export function planCentre(skeleton: SkeletonTransforms): FloorPoint {
  const [leftX, leftZ] = footCentre(skeleton[FOOT_SEGMENTS.left]);
  const [rightX, rightZ] = footCentre(skeleton[FOOT_SEGMENTS.right]);
  return [(leftX + rightX) / 2, (leftZ + rightZ) / 2];
}

export function footPlan(skeleton: SkeletonTransforms): FootPlan {
  const centre = planCentre(skeleton);
  const feet = SIDE_IDS.map((side) => {
    const transform = skeleton[FOOT_SEGMENTS[side]];
    const [cx, cy] = planPoint(footCentre(transform), centre);
    return { side, cx, cy, angle: footAngle(transform) };
  });
  return { centre, feet };
}
