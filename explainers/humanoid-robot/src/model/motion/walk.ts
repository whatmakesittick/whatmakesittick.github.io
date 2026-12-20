import { Quaternion, Vector3 } from 'three';
import { FULL_TURN, smoothstep, toRadians } from '@core/math';
import { SIDE_IDS } from '../../ids';
import type { GaitId, Point, RootTransform, Side } from '../../ids';
import { ANKLE_HEIGHT, FOOTFALLS } from '../layout';
import { STEP_LENGTH_M, STEP_SECONDS } from '../phases';
import { DOUBLE_SUPPORT_SECONDS, footPhaseAt, stanceFoot } from './feet';
import type { Planted } from './feet';
import { HIP_LAG_M, stanceKnee } from './gait';
import { STANCE_SHARE, STRIDE_SECONDS, curveAt, strideShare } from './gaitCurve';
import { hipSide } from './legs';
import { LEG_REACH_M, SHIN_M, THIGH_M, rootQuaternion } from './limbs';

interface GaitStyle {
  readonly sway: number;
  readonly swayLead: number;
  readonly lean: number;
  readonly turn: number;
}

const STYLES: Readonly<Record<GaitId, GaitStyle>> = {
  gen2: { sway: 0.02, swayLead: 0, lean: toRadians(3), turn: 1 },
  flat: { sway: 0.05, swayLead: -0.06, lean: toRadians(2), turn: 0.5 },
};

export const WALK_SPEED = STEP_LENGTH_M / STEP_SECONDS;
export const WALK_START_Z = (FOOTFALLS[0].ankle[2] + FOOTFALLS[1].ankle[2]) / 2;

const SWAY_CENTRE_SHARE = STANCE_SHARE / 2;
const FLAT_KNEE_MIN_RAD = toRadians(36);
const FLAT_SLOWING = 0.85;
const FLAT_SLOW_SECONDS = DOUBLE_SUPPORT_SECONDS + (STEP_SECONDS - DOUBLE_SUPPORT_SECONDS) / 2;
const FLAT_Z_OFFSET_M = 0;
const SCAN_SAMPLES = 140;
const LANDING_LEAD_SECONDS = 0.15;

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

function stanceHeight({ step }: Support, seconds: number, at: Point): number {
  const foot = stanceFoot(step, seconds, 'gen2');
  const knee = stanceKnee((seconds - step.lands) / STRIDE_SECONDS);
  const across = foot.ankle[0] - at[0];
  const along = foot.ankle[2] - at[2];
  const span = Math.min(kneeSpan(knee), LEG_REACH_M);
  return foot.ankle[1] + Math.sqrt(Math.max(span ** 2 - across ** 2 - along ** 2, 0));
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
  const share = lead === undefined ? 0 : smoothstep(seconds, lands - LANDING_LEAD_SECONDS, lands);
  const [x, , z] = root.position;
  return { ...root, position: [x, trail + ((lead ?? trail) - trail) * share, z] };
}

function flatZ(seconds: number): number {
  const amplitude = (FLAT_SLOWING * WALK_SPEED * STEP_SECONDS) / FULL_TURN;
  const turn = (FULL_TURN * (seconds - FLAT_SLOW_SECONDS)) / STEP_SECONDS;
  return WALK_START_Z + FLAT_Z_OFFSET_M + WALK_SPEED * seconds - amplitude * Math.sin(turn);
}

function flatReachSq(seconds: number): number {
  return (['right', 'left'] as const).reduce((most, side) => {
    const phase = footPhaseAt(side, seconds);
    if (phase.kind !== 'stance') return most;
    const across = phase.step.ankle[0] - (swayX(seconds, 'flat') + hipSide(side));
    return Math.max(most, across ** 2 + (phase.step.ankle[2] - flatZ(seconds)) ** 2);
  }, 0);
}

const FLAT_HEIGHT_M =
  ANKLE_HEIGHT +
  Math.sqrt(
    kneeSpan(FLAT_KNEE_MIN_RAD) ** 2 -
      Math.max(
        ...Array.from({ length: SCAN_SAMPLES }, (_, i) =>
          flatReachSq(STRIDE_SECONDS * (1 + i / SCAN_SAMPLES)),
        ),
      ),
  );

function flatRoot(seconds: number): RootTransform {
  return {
    position: [swayX(seconds, 'flat'), FLAT_HEIGHT_M, flatZ(seconds)],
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
