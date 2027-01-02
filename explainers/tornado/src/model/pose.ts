import type { FramingSlopes } from '@core/scene/lens';
import type { LandAt, Plan, Point, Pose, RegionBox } from '../ids';
import { towardsBearing } from './scale';

export const CAMERA = { fov: 38, near: 0.3, far: 260_000 } as const;

export interface Shot {
  readonly box: RegionBox;
  readonly fromDeg: number;
  readonly eyeM: number;
  readonly rise: number;
  readonly margin: number;
  readonly ground?: number;
}

const FARTHEST_M = 200_000;
const HALVINGS = 46;
const UP: Point = [0, 1, 0];
const LEAST_AWAY_M = 0.5;
const SIGHT = { checks: 120, until: 0.9, overSubjectM: 15, clearM: 1 } as const;

export function minus(a: Point, b: Point): Point {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}

export function dot(a: Point, b: Point): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

function cross(a: Point, b: Point): Point {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}

export function unit(a: Point): Point {
  const long = Math.hypot(...a) || 1;
  return [a[0] / long, a[1] / long, a[2] / long];
}

export function middleOf({ x, y, z }: RegionBox): Point {
  return [(x[0] + x[1]) / 2, (y[0] + y[1]) / 2, (z[0] + z[1]) / 2];
}

export function cornersOf({ x, y, z }: RegionBox): readonly Point[] {
  return x.flatMap((east) => y.flatMap((up) => z.map((south): Point => [east, up, south])));
}

export function seenAt({ position, target, zoom }: Pose, point: Point): Point {
  const ahead = unit(minus(target, position));
  const right = unit(cross(ahead, UP));
  const up = cross(right, ahead);
  const away = minus(point, position);
  const deep = dot(away, ahead);
  return [(dot(away, right) / deep) * zoom, (dot(away, up) / deep) * zoom, deep];
}

export function isSeen(pose: Pose, point: Point, slopes: FramingSlopes): boolean {
  const [across, up, deep] = seenAt(pose, point);
  return deep > 0 && Math.abs(across) <= slopes.horizontal && Math.abs(up) <= slopes.vertical;
}

export interface StandingShot {
  readonly box: RegionBox;
  readonly at: Plan;
  readonly eyeM: number;
  readonly margin: number;
}

export function standingPose(
  { box, at: [x, z], eyeM, margin }: StandingShot,
  slopes: FramingSlopes,
  landAt: LandAt,
): Pose {
  const plain: Pose = { position: [x, landAt(x, z) + eyeM, z], target: middleOf(box), zoom: 1 };
  const room = cornersOf(box).map((corner) => {
    const [across, up] = seenAt(plain, corner);
    return Math.min(slopes.horizontal / Math.abs(across), slopes.vertical / Math.abs(up));
  });
  return { ...plain, zoom: Math.min(...room) / margin };
}

export function overHills(pose: Pose, subject: Plan, landAt: LandAt): Pose {
  const [x, y, z] = pose.position;
  const seenM = landAt(...subject) + SIGHT.overSubjectM;
  const needed = Array.from({ length: SIGHT.checks }, (_, check) => {
    const share = (SIGHT.until * check) / SIGHT.checks;
    const hill = landAt(x + (subject[0] - x) * share, z + (subject[1] - z) * share);
    return (hill + SIGHT.clearM - seenM * share) / (1 - share);
  });
  return { ...pose, position: [x, Math.max(y, ...needed), z] };
}

function aimOverGround(
  { box, ground }: Shot,
  eyeY: number,
  away: number,
  steepest: number,
): number | null {
  if (ground === undefined) return null;
  const nearest = away - Math.hypot(box.x[1] - box.x[0], box.z[1] - box.z[0]) / 2;
  if (nearest < LEAST_AWAY_M) return null;
  const wanted = Math.atan(steepest * (1 - 2 * ground));
  const allowed = Math.atan(steepest) - Math.atan((eyeY - box.y[0]) / nearest);
  return eyeY + Math.tan(Math.min(wanted, allowed)) * away;
}

interface Framed {
  readonly key: string;
  readonly landAt: LandAt;
  readonly pose: Pose;
}

let framed: Framed | null = null;

export function framePose(shot: Shot, slopes: FramingSlopes, landAt: LandAt): Pose {
  const key = JSON.stringify([shot, slopes]);
  if (framed?.key !== key || framed.landAt !== landAt)
    framed = { key, landAt, pose: searchPose(shot, slopes, landAt) };
  return framed.pose;
}

function searchPose(shot: Shot, slopes: FramingSlopes, landAt: LandAt): Pose {
  const { box, fromDeg, eyeM, rise, margin } = shot;
  const middle = middleOf(box);
  const corners = cornersOf(box);
  const [east, south]: Plan = towardsBearing(fromDeg);
  const inside = { horizontal: slopes.horizontal / margin, vertical: slopes.vertical / margin };
  const poseFrom = (away: number): Pose => {
    const [x, z] = [middle[0] + east * away, middle[2] + south * away];
    const eyeY = landAt(x, z) + eyeM + rise * away;
    const aimY = aimOverGround(shot, eyeY, away, inside.vertical) ?? middle[1];
    return { position: [x, eyeY, z], target: [middle[0], aimY, middle[2]], zoom: 1 };
  };
  const fits = (away: number) => corners.every((corner) => isSeen(poseFrom(away), corner, inside));
  let [low, high] = [0, FARTHEST_M];
  for (let step = 0; step < HALVINGS; step += 1) {
    const away = (low + high) / 2;
    if (fits(away)) high = away;
    else low = away;
  }
  return poseFrom(high);
}
