import { FULL_TURN, toRadians } from '@core/math';
import { rockingAt } from '../../../model/motion';
import { HEAD_BONE } from './spineChain';

const PHASE_SAMPLES = 64;
const QUARTER_TURN = Math.PI / 2;

export interface StrokeShape {
  readonly tipPeakToPeakShare: number;
  readonly tipShare: number;
  readonly wavelengthShare: number;
  readonly flukeRootShare: number;
  readonly flukePitchRad: number;
  readonly flukeLeadRad: number;
  readonly flukeSpread: readonly number[];
  readonly bendStartShare: number;
  readonly bendPower: number;
}

export const ADULT_STROKE: StrokeShape = {
  tipPeakToPeakShare: 0.2,
  tipShare: 1.03,
  wavelengthShare: 1.09,
  flukeRootShare: 0.9,
  flukePitchRad: toRadians(20),
  flukeLeadRad: QUARTER_TURN,
  flukeSpread: [0.12, 0.32, 0.62],
  bendStartShare: 0.4,
  bendPower: 2,
};

export interface RockFrame {
  readonly pivotShare: number;
  readonly lengthM: number;
}

export class StrokePose {
  bendM = 0;
  readonly flukeBone: number;
  private readonly shape: StrokeShape;
  private readonly shares: readonly number[];
  private readonly lengthM: number;
  private readonly heights: Float32Array;
  private flukeHeavePhase = 0;

  constructor(shape: StrokeShape, jointShares: readonly number[], lengthM: number) {
    this.shape = shape;
    this.shares = jointShares;
    this.lengthM = lengthM;
    this.heights = new Float32Array(jointShares.length + 1);
    this.flukeBone = nearestJoint(jointShares, shape.flukeRootShare);
  }

  wave(share: number, phase: number): number {
    const { shape } = this;
    const travel = (shape.tipShare - share) / shape.wavelengthShare;
    const reach = Math.max(0, share - shape.bendStartShare) / (1 - shape.bendStartShare);
    const envelope = reach ** shape.bendPower;
    return this.bendM * envelope * Math.cos(FULL_TURN * (phase + travel) + Math.PI);
  }

  flukePitch(phase: number, amplitude: number): number {
    const { shape } = this;
    const turn = FULL_TURN * phase + this.flukeHeavePhase + shape.flukeLeadRad;
    return amplitude * shape.flukePitchRad * Math.cos(turn) - rockingAt(phase, amplitude).pitchRad;
  }

  angles(phase: number, amplitude: number, out: Float32Array): void {
    const { shares, lengthM, heights, flukeBone, shape } = this;
    for (let joint = 0; joint < shares.length; joint++) {
      heights[joint] = amplitude * this.wave(shares[joint], phase);
    }
    heights[shares.length] = amplitude * this.wave(1, phase);
    out[HEAD_BONE] = 0;
    for (let bone = HEAD_BONE + 1; bone < shares.length; bone++) {
      const end = bone + 1 < shares.length ? shares[bone + 1] : 1;
      out[bone] = Math.atan2(heights[bone] - heights[bone + 1], (end - shares[bone]) * lengthM);
    }
    const plate = this.flukePitch(phase, amplitude);
    const offset = plate - out[flukeBone];
    for (let bone = flukeBone; bone < shares.length; bone++) out[bone] = plate;
    shape.flukeSpread.forEach((share, k) => {
      out[flukeBone - shape.flukeSpread.length + k] += offset * share;
    });
  }

  matchFlukeHeave(rock: RockFrame): void {
    const share = this.shares[this.flukeBone];
    let re = 0;
    let im = 0;
    for (let step = 0; step < PHASE_SAMPLES; step++) {
      const phase = step / PHASE_SAMPLES;
      const rocking = rockingAt(phase, 1);
      const lever = (share - rock.pivotShare) * rock.lengthM;
      const height = this.wave(share, phase) - lever * Math.tan(rocking.pitchRad) + rocking.heaveM;
      re += height * Math.cos(FULL_TURN * phase);
      im -= height * Math.sin(FULL_TURN * phase);
    }
    this.flukeHeavePhase = Math.atan2(im, re);
  }
}

function nearestJoint(shares: readonly number[], share: number): number {
  let best = 0;
  shares.forEach((value, joint) => {
    if (Math.abs(value - share) < Math.abs(shares[best] - share)) best = joint;
  });
  return best;
}
