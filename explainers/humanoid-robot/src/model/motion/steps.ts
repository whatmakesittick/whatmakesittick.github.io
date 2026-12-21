import { Vector3 } from 'three';
import { toRadians } from '@core/math';
import type { GaitId, Point, RootTransform, Side } from '../../ids';
import { CLOSING_STEP } from '../phases';
import { footPhaseAt, relaxedToe, stanceFoot } from './feet';
import type { Swinging } from './feet';
import { legReach, legShape } from './gait';
import { STRIDE_SECONDS, strideShare } from './gaitCurve';
import type { FootPose } from './legs';
import { hipInWorld } from './legs';
import { ankleRoomPitch, reachingFoot } from './roll';
import { rootAt } from './root';

type Track = readonly [y: number, z: number, pitch: number];
type Sample = (at: number) => Track;

interface SwingStyle {
  readonly lift: number;
  readonly toeUp: number;
  readonly strike: Track;
}

const STRIKE_SPEED: Track = [-0.1, 0, 0];
const PLANNED_SWINGS: Readonly<Record<GaitId, SwingStyle>> = {
  gen2: { lift: 0.04, toeUp: 0, strike: STRIKE_SPEED },
  flat: { lift: 0.06, toeUp: 0, strike: STRIKE_SPEED },
};
const DATA_SWING: SwingStyle = { lift: 0.045, toeUp: toRadians(12), strike: STRIKE_SPEED };
const CLOSING_SWINGS: Readonly<Record<GaitId, SwingStyle>> = {
  gen2: { lift: 0.02, toeUp: toRadians(25), strike: [-0.05, 0.45, 0] },
  flat: { lift: 0.045, toeUp: 0, strike: STRIKE_SPEED },
};
const RATE_SECONDS = 0.01;

interface End {
  readonly value: Track;
  readonly rate: Track;
  readonly bend: Track;
}

const hip = new Vector3();
const NO_BASE: Track = [0, 0, 0];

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

function dataTrack(side: Side, phase: Swinging): Sample {
  return (at) => {
    const legShare = (at - phase.from.lands) / STRIDE_SECONDS;
    const shape = legShape(legShare, strideShare(at));
    const reach = legReach(shape);
    const [, y, z] = hipAt(side, rootAt(at, 'gen2'));
    return [y - reach.down, z + reach.ahead, shape.foot];
  };
}

function endOf(sample: Sample, at: number, step: number, push: Track = NO_BASE): End {
  const [a, b, c] = [sample(at), sample(at + step), sample(at + 2 * step)];
  const rate = (k: number) => (4 * b[k] - 3 * a[k] - c[k]) / (2 * step) + push[k];
  const bend = (k: number) => (a[k] - 2 * b[k] + c[k]) / step ** 2;
  return { value: a, rate: [rate(0), rate(1), rate(2)], bend: [0, bend(1), bend(2)] };
}

function cubic(s: number, span: number, from: End, to: End, k: number): number {
  const [s2, s3] = [s * s, s * s * s];
  return (
    (2 * s3 - 3 * s2 + 1) * from.value[k] +
    (s3 - 2 * s2 + s) * span * from.rate[k] +
    (3 * s2 - 2 * s3) * to.value[k] +
    (s3 - s2) * span * to.rate[k]
  );
}

function quintic(s: number, span: number, from: End, to: End, k: number): number {
  const [s2, s3] = [s * s, s * s * s];
  const [s4, s5] = [s3 * s, s3 * s2];
  return (
    (1 - 10 * s3 + 15 * s4 - 6 * s5) * from.value[k] +
    (s - 6 * s3 + 8 * s4 - 3 * s5) * span * from.rate[k] +
    ((s2 - 3 * s3 + 3 * s4 - s5) / 2) * span ** 2 * from.bend[k] +
    (10 * s3 - 15 * s4 + 6 * s5) * to.value[k] +
    (7 * s4 - 4 * s3 - 3 * s5) * span * to.rate[k]
  );
}

function swingStyle(gait: GaitId, to: Swinging['to']): SwingStyle {
  if (to.lands === CLOSING_STEP.lands) return CLOSING_SWINGS[gait];
  return gait === 'gen2' && to.walking ? DATA_SWING : PLANNED_SWINGS[gait];
}

function swingFoot(side: Side, phase: Swinging, seconds: number, gait: GaitId): FootPose {
  const { from, to, progress } = phase;
  const onData = gait === 'gen2' && to.walking;
  const base = onData ? dataTrack(side, phase) : () => NO_BASE;
  const offset =
    (step: typeof from): Sample =>
    (at) => {
      const foot = plantedFoot(side, step, at, gait, rootAt(at, gait));
      const [y, z, pitch] = base(at);
      return [foot.ankle[1] - y, foot.ankle[2] - z, foot.pitch - pitch];
    };
  const style = swingStyle(gait, to);
  const start = endOf(offset(from), from.lifts, -RATE_SECONDS);
  const end = endOf(offset(to), to.lands, RATE_SECONDS, style.strike);
  const span = to.lands - from.lifts;
  const now = base(seconds);
  const blend = onData ? quintic : cubic;
  const track = (k: number) => now[k] + blend(progress, span, start, end, k);
  const bump = Math.sin(Math.PI * progress) ** 2;
  const liftToe = plantedFoot(side, from, from.lifts, gait, rootAt(from.lifts, gait));
  return {
    ankle: [from.ankle[0], track(0) + style.lift * bump, track(1)],
    pitch: track(2) + style.toeUp * bump,
    toe: relaxedToe(liftToe, progress),
  };
}

export function footAt(side: Side, seconds: number, gait: GaitId, root: RootTransform): FootPose {
  const phase = footPhaseAt(side, seconds);
  if (phase.kind === 'stance') return plantedFoot(side, phase.step, seconds, gait, root);
  const swing = swingFoot(side, phase, seconds, gait);
  return { ...swing, pitch: ankleRoomPitch(hipAt(side, root), swing, gait) };
}
