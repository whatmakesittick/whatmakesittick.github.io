import { clamp, toRadians } from '@core/math';

export type PlanePoint = readonly [x: number, y: number];

export interface LinkageArm {
  readonly ground: PlanePoint;
  readonly length: number;
  readonly pin: PlanePoint;
}

export interface LinkagePose {
  readonly hub: PlanePoint;
  readonly axis: PlanePoint;
  readonly pins: readonly [PlanePoint, PlanePoint];
  readonly armAngles: readonly [number, number];
}

export const DRIVE_ARM: LinkageArm = { ground: [0.17, 0.048], length: 0.521, pin: [-0.8, 0.01] };
export const FOLLOWER_ARM: LinkageArm = {
  ground: [0.1083, 0.0963],
  length: 0.4672,
  pin: [-0.8, 0.19],
};
export const LINKAGE_ARMS = [DRIVE_ARM, FOLLOWER_ARM] as const;

export const DRIVE_ARM_SIDE_OFFSET_M = 0.15;
export const NACELLE_FRONT_FROM_JOINT_M = 0.19;
export const NACELLE_NOSE_RADIUS_M = 0.26;
export const CRUISE_HUB: PlanePoint = [0.45, 0];
export const HOVER_HUB: PlanePoint = [0.6, 0.54];
export const LINKAGE_BRANCH = 1;

const MAX_TILT_DEG = 90;

function rotate(angle: number, [a, b]: PlanePoint): PlanePoint {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  return [a * cos - b * sin, a * sin + b * cos];
}

function circleCentre(arm: LinkageArm, angle: number): PlanePoint {
  const [px, py] = rotate(angle, arm.pin);
  return [arm.ground[0] - px, arm.ground[1] - py];
}

export function linkagePose(tiltDeg: number): LinkagePose {
  const angle = toRadians(clamp(tiltDeg, 0, MAX_TILT_DEG));
  const [x0, y0] = circleCentre(DRIVE_ARM, angle);
  const [x1, y1] = circleCentre(FOLLOWER_ARM, angle);
  const r0 = DRIVE_ARM.length;
  const r1 = FOLLOWER_ARM.length;
  const dx = x1 - x0;
  const dy = y1 - y0;
  const gap = Math.hypot(dx, dy);
  const along = (r0 * r0 - r1 * r1 + gap * gap) / (2 * gap);
  const across = Math.sqrt(Math.max(0, r0 * r0 - along * along)) * LINKAGE_BRANCH;
  const mx = x0 + (along * dx) / gap;
  const my = y0 + (along * dy) / gap;
  const hub: PlanePoint = [mx + (across * dy) / gap, my - (across * dx) / gap];
  const pins = LINKAGE_ARMS.map((arm) => {
    const [px, py] = rotate(angle, arm.pin);
    return [hub[0] + px, hub[1] + py] as PlanePoint;
  }) as unknown as readonly [PlanePoint, PlanePoint];
  const armAngles = LINKAGE_ARMS.map((arm, i) =>
    Math.atan2(pins[i][1] - arm.ground[1], pins[i][0] - arm.ground[0]),
  ) as unknown as readonly [number, number];
  return { hub, axis: [Math.cos(angle), Math.sin(angle)], pins, armAngles };
}
