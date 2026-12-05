import type { BodyGeometry } from '../meshData';
import type { SpineChain } from '../spineChain';
import type { StrokePose, StrokeShape } from '../strokePose';
import { rockedHeight } from './rocking';

const AXES = 3;
const FLUKE_FROM_SHARE = 0.9;
const PHASE_STEPS = 48;
const ROUNDS = 40;

interface CalibrationTarget {
  readonly chain: SpineChain;
  readonly stroke: StrokePose;
  point(x: number, y: number, z: number, out: Float32Array): void;
}

interface CalibrationSpec {
  readonly lengthM: number;
  readonly skin: BodyGeometry;
  readonly stroke: StrokeShape;
  readonly rockPivotShare: number;
}

export function flukeTipVertex(skin: BodyGeometry, lengthM: number): number {
  let best = 0;
  for (let v = 0; v < skin.vertexCount; v++) {
    const share = (lengthM / 2 - skin.positions[v * AXES]) / lengthM;
    if (share < FLUKE_FROM_SHARE) continue;
    if (Math.abs(skin.positions[v * AXES + 2]) > Math.abs(skin.positions[best * AXES + 2]))
      best = v;
  }
  return best;
}

export function rockedTipSpan(
  target: CalibrationTarget,
  spec: CalibrationSpec,
  amplitude: number,
): number {
  const { skin, lengthM } = spec;
  const tip = flukeTipVertex(skin, lengthM);
  const pivotX = lengthM / 2 - spec.rockPivotShare * lengthM;
  const pitch = new Float32Array(target.chain.boneCount);
  const yaw = new Float32Array(target.chain.boneCount);
  const out = new Float32Array(AXES);
  let low = Infinity;
  let high = -Infinity;
  for (let step = 0; step < PHASE_STEPS; step++) {
    const phase = step / PHASE_STEPS;
    target.stroke.angles(phase, amplitude, pitch);
    target.chain.pose({ pitch, yaw });
    const at = tip * AXES;
    target.point(skin.positions[at], skin.positions[at + 1], skin.positions[at + 2], out);
    const height = rockedHeight(out[0], out[1], phase, amplitude, pivotX);
    low = Math.min(low, height);
    high = Math.max(high, height);
  }
  return high - low;
}

export function calibrateStroke(target: CalibrationTarget, spec: CalibrationSpec): void {
  const goal = spec.stroke.tipPeakToPeakShare * spec.lengthM;
  const rock = { pivotShare: spec.rockPivotShare, lengthM: spec.lengthM };
  let low = 0;
  let high = goal;
  for (let round = 0; round < ROUNDS; round++) {
    target.stroke.bendM = (low + high) / 2;
    target.stroke.matchFlukeHeave(rock);
    if (rockedTipSpan(target, spec, 1) < goal) low = target.stroke.bendM;
    else high = target.stroke.bendM;
  }
  target.stroke.bendM = (low + high) / 2;
  target.stroke.matchFlukeHeave(rock);
}
