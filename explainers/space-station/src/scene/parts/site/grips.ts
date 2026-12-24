import type { Matrix4 } from 'three';
import { Vector3 } from 'three';
import { lerp } from '@core/math';
import type { Point3 } from '../../geometry/repair/solids';
import { LINE } from '../repair/dimensions';
import { toTriple } from '../repair/suit/figure';
import type { HandTarget, Side } from '../repair/suit/figure';
import { sway } from './moment';

export interface Grip {
  readonly bar: Vector3;
  readonly fingers: Vector3;
  readonly back: Vector3;
  readonly radius: number;
  readonly curl: number;
}

const RAIL_RADIUS = 0.0125;
const LEVER_RADIUS = 0.0075;
const HOSE_RADIUS = LINE.thick / 2 + LINE.lagging;
const LOOSE_CURL = 0.35;
const OPENING = 0.55;

const mirrored = ([x, y, z]: Point3, side: Side): Vector3 => new Vector3(x * side, y, z);

const LEFT_HAND_HOLDS = {
  levelRail: { fingers: [-0.16, 0.42, 0.9], back: [0.12, 1, -0.55], radius: RAIL_RADIUS, curl: 1 },
  uprightBar: { fingers: [-0.35, 0.1, 1], back: [1, 0, 0.3], radius: RAIL_RADIUS, curl: 1 },
  lever: { fingers: [-0.55, -0.25, 0.8], back: [0.35, 0.8, 0.45], radius: LEVER_RADIUS, curl: 1 },
  hose: {
    fingers: [-0.35, 0.55, 0.65],
    back: [0.75, 0.25, -0.35],
    radius: HOSE_RADIUS,
    curl: 0.66,
  },
  plug: { fingers: [-0.45, 0.62, 0.62], back: [0.85, 0.35, -0.2], radius: 0.021, curl: 0.82 },
  driver: { fingers: [-0.95, 0.1, 0.3], back: [0.1, 1, 0], radius: 0.021, curl: 0.82 },
  hip: { fingers: [-0.3, -0.4, 0.9], back: [1, 0, 0.3], radius: 0.021, curl: 0.82 },
  open: {
    fingers: [-0.2, 0.35, 0.95],
    back: [0.25, 1, -0.4],
    radius: RAIL_RADIUS,
    curl: LOOSE_CURL,
  },
  idle: {
    fingers: [-0.25, -0.35, 0.9],
    back: [0.45, 0.85, 0.3],
    radius: RAIL_RADIUS,
    curl: LOOSE_CURL,
  },
} as const;

export type HoldName = keyof typeof LEFT_HAND_HOLDS;

export function gripAround(
  hold: HoldName,
  bar: Vector3,
  way: Vector3,
  frame: Matrix4,
  side: Side,
): Grip {
  const usual = gripOn(hold, bar, side);
  const axis = way.clone().transformDirection(frame.clone().invert());
  const back = usual.back.clone().addScaledVector(axis, -usual.back.dot(axis)).normalize();
  const fingers = back.clone().cross(axis);
  if (fingers.dot(usual.fingers) < 0) fingers.negate();
  return { ...usual, fingers, back };
}

export function gripOn(hold: HoldName, bar: Vector3, side: Side): Grip {
  const { fingers, back, radius, curl } = LEFT_HAND_HOLDS[hold];
  return { bar, fingers: mirrored(fingers, side), back: mirrored(back, side), radius, curl };
}

export function mixGrips(from: Grip, to: Grip, share: number): Grip {
  const swing = Math.sin(share * Math.PI);
  const travel = from.bar.distanceTo(to.bar);
  const openness = Math.min(1, travel / OPENING);
  return {
    bar: from.bar.clone().lerp(to.bar, share),
    fingers: from.fingers.clone().lerp(to.fingers, share),
    back: from.back.clone().lerp(to.back, share),
    radius: lerp(from.radius, to.radius, share),
    curl: lerp(from.curl, to.curl, share) * (1 - OPENING * swing * openness),
  };
}

export function handAt(grip: Grip, frame: Matrix4, side: Side, elbow: Point3): HandTarget {
  const { fingers, back, radius, curl } = grip;
  const bar = grip.bar.clone().applyMatrix4(frame.clone().invert());
  return {
    bar: toTriple(bar),
    fingers: toTriple(fingers),
    back: toTriple(back),
    elbow: toTriple(mirrored(elbow, side)),
    radius,
    curl,
  };
}

const IDLE = { x: 0.27, y: 1.16, z: 0.42 } as const;

export function idleGrip(frame: Matrix4, side: Side, phase: number): Grip {
  const rest = new Vector3(
    side * IDLE.x + 0.03 * sway(phase, side),
    IDLE.y + 0.05 * sway(phase, 3 + side),
    IDLE.z + 0.03 * sway(phase, 5 - side),
  );
  return gripOn('idle', rest.applyMatrix4(frame), side);
}
