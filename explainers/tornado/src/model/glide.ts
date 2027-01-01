import { easeInOutCubic, lerp, wrapAngle } from '@core/math';
import type { LandAt, Point, Pose } from '../ids';
import { minus } from './pose';

const CHECKS = 400;
const CLEAR_M = 1.6;
const CLEAR_FAR = 0.005;
const SAME_SIZE = 1e-3;
const LEANS = [0.35, 0.5, 0.7, 1, 1.4, 2, 2.8] as const;

interface Arm {
  readonly flat: number;
  readonly turn: number;
}

interface Climb {
  readonly heightM: number;
  readonly lean: number;
}

export interface GlidePlan {
  readonly from: Pose;
  readonly climb: Climb;
}

const LEVEL: Climb = { heightM: 0, lean: 1 };

function armOf({ position, target }: Pose): Arm {
  const [x, , z] = minus(position, target);
  return { flat: Math.hypot(x, z), turn: Math.atan2(x, z) };
}

function leftToShift(zoom: number, left: number): number {
  return Math.abs(zoom) < SAME_SIZE ? left : Math.expm1(zoom * left) / Math.expm1(zoom);
}

function straight(from: Pose, to: Pose, share: number): Pose {
  const left = 1 - share;
  const [start, end] = [armOf(from), armOf(to)];
  const closer = Math.log(start.flat / end.flat);
  const shift = leftToShift(closer, left);
  const along = (axis: 0 | 1 | 2) => lerp(to.target[axis], from.target[axis], shift);
  const target: Point = [along(0), along(1), along(2)];
  const flat = end.flat * Math.exp(closer * left);
  const turn = end.turn + wrapAngle(start.turn - end.turn) * left;
  return {
    target,
    position: [
      target[0] + flat * Math.sin(turn),
      lerp(to.position[1], from.position[1], shift),
      target[2] + flat * Math.cos(turn),
    ],
    zoom: to.zoom * Math.exp(Math.log(from.zoom / to.zoom) * left),
  };
}

function swell(share: number, lean: number): number {
  return 1 - (2 * share ** lean - 1) ** 4;
}

export function planGlide(from: Pose, to: Pose, landAt: LandAt): GlidePlan {
  const lacks = Array.from({ length: CHECKS - 1 }, (_, check) => {
    const share = (check + 1) / CHECKS;
    const pose = straight(from, to, easeInOutCubic(share));
    const [x, y, z] = pose.position;
    const clear = CLEAR_M + CLEAR_FAR * armOf(pose).flat * swell(share, 1);
    return { share, lack: landAt(x, z) + clear - y };
  });
  const climbs = LEANS.map((lean) => ({
    lean,
    heightM: Math.max(0, ...lacks.map(({ share, lack }) => lack / swell(share, lean))),
  }));
  const least = climbs.reduce((best, next) => (next.heightM < best.heightM ? next : best));
  return { from, climb: least.heightM > 0 ? least : LEVEL };
}

export function glideAt({ from, climb }: GlidePlan, to: Pose, share: number): Pose {
  if (share >= 1) return to;
  if (share <= 0) return from;
  const { position, target, zoom } = straight(from, to, easeInOutCubic(share));
  const climbed = climb.heightM * swell(share, climb.lean);
  return {
    position: [position[0], position[1] + climbed, position[2]],
    target: [target[0], target[1] + climbed * (1 - share), target[2]],
    zoom,
  };
}
