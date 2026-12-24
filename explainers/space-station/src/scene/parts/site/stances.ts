import { Matrix4, Vector3 } from 'three';
import { lerp, smoothstep } from '@core/math';
import { BODY, LEFT, RIGHT } from '../repair/suit/figure';
import { mixFrames, playStages, shifted } from './frames';
import { idleGrip, mixGrips } from './grips';
import type { Grip } from './grips';
import type { Moment } from './moment';

export interface Stance {
  readonly frame: Matrix4;
  readonly lean: number;
  readonly twist: number;
  readonly plateYaw?: number;
}

export type Plan<T> = readonly (readonly [from: number, to: number, at: (moment: Moment) => T])[];

export function play<T>(
  plan: Plan<T>,
  moment: Moment,
  mix: (from: T, to: T, share: number) => T,
): T {
  const stages = plan.map(([from, to, at]) => ({ from, to, at: () => at(moment) }));
  return playStages(stages, moment.phase, mix);
}

export const mixStances =
  (detour: Vector3) =>
  (from: Stance, to: Stance, share: number): Stance => ({
    frame: shifted(
      mixFrames(from.frame, to.frame, share),
      detour.clone().multiplyScalar(Math.sin(share * Math.PI)),
    ),
    lean: lerp(from.lean, to.lean, share),
    twist: lerp(from.twist, to.twist, share),
    plateYaw: lerp(from.plateYaw ?? 0, to.plateYaw ?? 0, share),
  });

export type GripPlan = Plan<Grip>;

const FACING_TRUSS = new Matrix4().makeBasis(
  new Vector3(-1, 0, 0),
  new Vector3(0, 0, -1),
  new Vector3(0, -1, 0),
);

const SHOULDERS = new Matrix4().makeTranslation(0, BODY.waist + BODY.shoulder.y, 0);
const SHOULDERS_BACK = SHOULDERS.clone().invert();

export interface Turn {
  readonly bodyLeft?: number;
  readonly feetLeft?: number;
}

export function facingTruss(
  x: number,
  y: number,
  z: number,
  { bodyLeft = 0, feetLeft = 0 }: Turn = {},
): Matrix4 {
  return FACING_TRUSS.clone()
    .setPosition(x, y, z)
    .multiply(new Matrix4().makeRotationY(bodyLeft))
    .multiply(SHOULDERS)
    .multiply(new Matrix4().makeRotationZ(feetLeft))
    .multiply(SHOULDERS_BACK);
}

const HANDS_ON = { from: 0.55, to: 1 } as const;

export function arrivingHands(
  [left, right]: readonly [Grip, Grip],
  frame: Matrix4,
  { phase, repair }: Moment,
): readonly [Grip, Grip] {
  if (repair.walkers >= 1) return [left, right];
  const there = smoothstep(repair.walkers, HANDS_ON.from, HANDS_ON.to);
  return [
    mixGrips(idleGrip(frame, LEFT, phase), left, there),
    mixGrips(idleGrip(frame, RIGHT, phase), right, there),
  ];
}
