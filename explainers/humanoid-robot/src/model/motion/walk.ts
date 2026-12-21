import { Quaternion, Vector3 } from 'three';
import { FULL_TURN, smoothstep, toRadians } from '@core/math';
import { SIDE_IDS } from '../../ids';
import type { GaitId, Point, RootTransform, Side } from '../../ids';
import { ANKLE_HEIGHT, FOOTFALLS, STANCE_HALF_WIDTH } from '../layout';
import { STEP_LENGTH_M, STEP_SECONDS } from '../phases';
import { footPhaseAt, stanceFoot } from './feet';
import type { Planted } from './feet';
import { HIP_LAG_M, stanceKnee } from './gait';
import {
  DOUBLE_SUPPORT_SECONDS,
  STANCE_SHARE,
  STRIDE_SECONDS,
  curveAt,
  strideShare,
} from './gaitCurve';
import { hipSide } from './legs';
import { HIP_HALF_SPAN_M, LEG_REACH_M, SHIN_M, THIGH_M, rootQuaternion } from './limbs';

interface GaitStyle {
  readonly sway: number;
  readonly swayLead: number;
  readonly lean: number;
  readonly turn: number;
}

const STYLES: Readonly<Record<GaitId, GaitStyle>> = {
  gen2: { sway: 0.02, swayLead: 0, lean: toRadians(3), turn: 1 },
  flat: { sway: 0.05, swayLead: -0.06, lean: toRadians(5), turn: 0.5 },
};

export const WALK_SPEED = STEP_LENGTH_M / STEP_SECONDS;
export const WALK_START_Z = (FOOTFALLS[0].ankle[2] + FOOTFALLS[1].ankle[2]) / 2;

const SWAY_CENTRE_SHARE = STANCE_SHARE / 2;
export const FLAT_KNEE_RAD = toRadians(56);
const FLAT_DIP_M = 0.03;
const FLAT_ACROSS_M = STANCE_HALF_WIDTH - HIP_HALF_SPAN_M;
const FLAT_SLOWING = 0.85;
export const FLAT_SLOW_SECONDS =
  DOUBLE_SUPPORT_SECONDS + (STEP_SECONDS - DOUBLE_SUPPORT_SECONDS) / 2;
const FLAT_Z_OFFSET_M = -0.05;
const LANDING_LEAD_SECONDS = 0.25;
const LANDING_LAG_SECONDS = 0.18;
const RATE_SECONDS = 0.01;

const pelvisTurn = new Quaternion();
const offset = new Vector3();

function swayX(seconds: number, gait: GaitId): number {
  return (
    -STYLES[gait].sway *
    Math.cos(FULL_TURN * (strideShare(seconds) - SWAY_CENTRE_SHARE + STYLES[gait].swayLead))
  );
}

function turnOf(seconds: number, gait: GaitId) {
  const share = strideShare(seconds);
  const scale = STYLES[gait].turn;
  return {
    yaw: scale * curveAt('pelvisRotation', share),
    roll: scale * curveAt('pelvisObliquity', share),
  };
}

interface Support {
  readonly side: Side;
  readonly step: Planted['step'];
}

function kneeSpan(kneeRad: number): number {
  return Math.sqrt(THIGH_M ** 2 + SHIN_M ** 2 + 2 * THIGH_M * SHIN_M * Math.cos(kneeRad));
}

function gen2Z(seconds: number): number {
  return WALK_START_Z + HIP_LAG_M + WALK_SPEED * seconds;
}

function supportLeg(step: Planted['step'], seconds: number): [...Point, number] {
  const leg = (at: number): [...Point, number] => [
    ...stanceFoot(step, at, 'gen2').ankle,
    stanceKnee((at - step.lands) / STRIDE_SECONDS),
  ];
  if (seconds >= step.lands) return leg(seconds);
  const [landed, after] = [leg(step.lands), leg(step.lands + RATE_SECONDS)];
  const share = (seconds - step.lands) / RATE_SECONDS;
  return [0, 1, 2, 3].map((k) => landed[k] + (after[k] - landed[k]) * share) as [...Point, number];
}

function stanceHeight({ step }: Support, seconds: number, at: Point): number {
  const [x, y, z, knee] = supportLeg(step, seconds);
  const span = Math.min(kneeSpan(knee), LEG_REACH_M);
  return y + Math.sqrt(Math.max(span ** 2 - (x - at[0]) ** 2 - (z - at[2]) ** 2, 0));
}

function supportOf(side: Side, seconds: number): Support | null {
  const phase = footPhaseAt(side, seconds);
  if (phase.kind === 'stance') return phase.step.walking ? { side, step: phase.step } : null;
  const near = phase.to.walking && seconds >= phase.to.lands - LANDING_LEAD_SECONDS;
  return near ? { side, step: phase.to } : null;
}

export function blendRoots(from: RootTransform, to: RootTransform, share: number): RootTransform {
  const mix = (a: number, b: number) => a + (b - a) * share;
  return {
    position: [
      mix(from.position[0], to.position[0]),
      mix(from.position[1], to.position[1]),
      mix(from.position[2], to.position[2]),
    ],
    yaw: mix(from.yaw, to.yaw),
    pitch: mix(from.pitch, to.pitch),
    roll: mix(from.roll, to.roll),
  };
}

function hipAt(side: Side, root: RootTransform): Point {
  rootQuaternion(root, pelvisTurn);
  offset.set(hipSide(side), 0, 0).applyQuaternion(pelvisTurn);
  const [x, y, z] = root.position;
  return [x + offset.x, y + offset.y, z + offset.z];
}

function supportHeight(support: Support, seconds: number, root: RootTransform): number {
  const hip = hipAt(support.side, root);
  return stanceHeight(support, seconds, hip) - (hip[1] - root.position[1]);
}

function gen2Root(seconds: number): RootTransform {
  const root: RootTransform = {
    position: [swayX(seconds, 'gen2'), 0, gen2Z(seconds)],
    pitch: STYLES.gen2.lean,
    ...turnOf(seconds, 'gen2'),
  };
  const supports = SIDE_IDS.flatMap((side) => supportOf(side, seconds) ?? []).sort(
    (one, other) => one.step.lands - other.step.lands,
  );
  const [trail, lead] = supports.map((support) => supportHeight(support, seconds, root));
  const { lands } = supports[supports.length - 1].step;
  const share =
    lead === undefined
      ? 0
      : smoothstep(seconds, lands - LANDING_LEAD_SECONDS, lands + LANDING_LAG_SECONDS);
  const [x, , z] = root.position;
  return { ...root, position: [x, trail + ((lead ?? trail) - trail) * share, z] };
}

function flatZ(seconds: number): number {
  const amplitude = (FLAT_SLOWING * WALK_SPEED * STEP_SECONDS) / FULL_TURN;
  const turn = (FULL_TURN * (seconds - FLAT_SLOW_SECONDS)) / STEP_SECONDS;
  return WALK_START_Z + FLAT_Z_OFFSET_M + WALK_SPEED * seconds - amplitude * Math.sin(turn);
}

const FLAT_TOP_M = ANKLE_HEIGHT + Math.sqrt(kneeSpan(FLAT_KNEE_RAD) ** 2 - FLAT_ACROSS_M ** 2);

function flatHeight(seconds: number): number {
  const turn = (FULL_TURN * (seconds - DOUBLE_SUPPORT_SECONDS / 2)) / STEP_SECONDS;
  return FLAT_TOP_M - (FLAT_DIP_M * (1 + Math.cos(turn))) / 2;
}

function flatRoot(seconds: number): RootTransform {
  return {
    position: [swayX(seconds, 'flat'), flatHeight(seconds), flatZ(seconds)],
    pitch: STYLES.flat.lean,
    ...turnOf(seconds, 'flat'),
  };
}

export function walkRoot(seconds: number, gait: GaitId): RootTransform {
  return gait === 'gen2' ? gen2Root(seconds) : flatRoot(seconds);
}

export function meanWalkZ(seconds: number): number {
  return WALK_START_Z + WALK_SPEED * seconds;
}
