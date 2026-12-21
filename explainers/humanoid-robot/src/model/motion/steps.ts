import { Vector3 } from 'three';
import { smoothstep, toRadians } from '@core/math';
import type { GaitId, Point, RootTransform, Side } from '../../ids';
import { footPhaseAt, landingFoot, plannedSwing, relaxedToe, stanceFoot } from './feet';
import type { Swinging } from './feet';
import { legReach, legShape } from './gait';
import { STRIDE_SECONDS, strideShare } from './gaitCurve';
import type { FootPose } from './legs';
import { hipInWorld } from './legs';
import { ankleRoomPitch, reachingFoot } from './roll';
import { rootAt } from './root';

const SWING_LIFT_M: Readonly<Record<GaitId, number>> = { gen2: 0.04, flat: 0.06 };
const SWING_CLEARANCE = { lift: 0.045, toeUp: toRadians(12) } as const;
const RATE_SECONDS = 0.01;
const VELOCITY_FADE_SHARE = 0.35;
const ARC_RISE_SHARE = 0.3;

const hip = new Vector3();

function hipAt(side: Side, root: RootTransform): Point {
  const { x, y, z } = hipInWorld(side, root, hip);
  return [x, y, z];
}

function plantedFoot(
  side: Side,
  step: Parameters<typeof stanceFoot>[0],
  seconds: number,
  gait: GaitId,
  root: RootTransform,
): FootPose {
  const { pitch } = stanceFoot(step, seconds, gait);
  return reachingFoot(step.ankle, pitch, hipAt(side, root), gait);
}

function liftPose(side: Side, phase: Swinging, gait: GaitId): FootPose {
  const { from } = phase;
  return plantedFoot(side, from, from.lifts, gait, rootAt(from.lifts, gait));
}

function dataAnkle(side: Side, seconds: number, legShare: number): Point {
  const [x, y, z] = hipAt(side, rootAt(seconds, 'gen2'));
  const reach = legReach(legShape(legShare, strideShare(seconds)));
  return [x, y - reach.down, z + reach.ahead];
}

function velocityFade(progress: number): number {
  return Math.max(1 - progress / VELOCITY_FADE_SHARE, 0) ** 2;
}

interface Track {
  readonly before: number;
  readonly lift: number;
  readonly land: number;
}

function correction(wanted: Track, data: Track, blend: number, carry: number): number {
  const rate = wanted.lift - wanted.before - (data.lift - data.before);
  return (wanted.lift - data.lift) * (1 - blend) + (wanted.land - data.land) * blend + rate * carry;
}

function swingArc(progress: number): number {
  return Math.sin(Math.PI * progress) * smoothstep(progress, 0, ARC_RISE_SHARE);
}

function dataSwing(side: Side, phase: Swinging, seconds: number): FootPose {
  const { from, to, progress } = phase;
  const beforeLift = from.lifts - RATE_SECONDS;
  const lift = liftPose(side, phase, 'gen2');
  const before = plantedFoot(side, from, beforeLift, 'gen2', rootAt(beforeLift, 'gen2'));
  const land = landingFoot(to, 'gen2');
  const shareOf = (at: number) => (at - from.lands) / STRIDE_SECONDS;
  const ankleOf = (at: number) => dataAnkle(side, at, shareOf(at));
  const pitchOf = (at: number) => legShape(shareOf(at), strideShare(at)).foot;
  const data = [ankleOf(beforeLift), ankleOf(from.lifts), ankleOf(to.lands)];
  const now = ankleOf(seconds);
  const blend = smoothstep(progress);
  const carry = ((seconds - from.lifts) * velocityFade(progress)) / RATE_SECONDS;
  const fix = (axis: number) =>
    correction(
      { before: before.ankle[axis], lift: lift.ankle[axis], land: land.ankle[axis] },
      { before: data[0][axis], lift: data[1][axis], land: data[2][axis] },
      blend,
      carry,
    );
  const pitchFix = correction(
    { before: before.pitch, lift: lift.pitch, land: land.pitch },
    { before: pitchOf(beforeLift), lift: pitchOf(from.lifts), land: pitchOf(to.lands) },
    blend,
    carry,
  );
  return {
    ankle: [
      from.ankle[0],
      now[1] + fix(1) + SWING_CLEARANCE.lift * swingArc(progress),
      now[2] + fix(2),
    ],
    pitch: pitchOf(seconds) + pitchFix + SWING_CLEARANCE.toeUp * Math.sin(Math.PI * progress) ** 2,
    toe: relaxedToe(lift, progress),
  };
}

export function footAt(side: Side, seconds: number, gait: GaitId, root: RootTransform): FootPose {
  const phase = footPhaseAt(side, seconds);
  if (phase.kind === 'stance') return plantedFoot(side, phase.step, seconds, gait, root);
  if (gait === 'gen2' && phase.to.walking) {
    const swing = dataSwing(side, phase, seconds);
    return { ...swing, pitch: ankleRoomPitch(hipAt(side, root), swing, gait) };
  }
  const swing = plannedSwing(
    liftPose(side, phase, gait),
    landingFoot(phase.to, gait),
    phase.progress,
    SWING_LIFT_M[gait],
  );
  return { ...swing, pitch: ankleRoomPitch(hipAt(side, root), swing, gait) };
}
