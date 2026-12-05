import { FULL_TURN, toRadians } from '@core/math';

const CALIBRATION_STEPS = 48;
const CALIBRATION_ROUNDS = 40;
const HEAD_BONE = 0;
const FRONT_BONE = 1;

export interface StrokeShape {
  readonly rockAmplitudeRad: number;
  readonly pivotShare: number;
  readonly heaveAmplitudeM: number;
  readonly heaveLeadRad: number;
  readonly surgeAmplitudeM: number;
  readonly surgeSecondShare: number;
  readonly tipPeakToPeakShare: number;
  readonly tipShare: number;
  readonly wavelengthShare: number;
  readonly tailLagTurns: number;
  readonly bendEnvelope: readonly (readonly [share: number, weight: number])[];
}

export const ADULT_STROKE: StrokeShape = {
  rockAmplitudeRad: toRadians(4.3),
  pivotShare: 0.42,
  heaveAmplitudeM: 0.15,
  heaveLeadRad: toRadians(78),
  surgeAmplitudeM: 0.06,
  surgeSecondShare: 0.4,
  tipPeakToPeakShare: 0.2,
  tipShare: 1.03,
  wavelengthShare: 1.09,
  tailLagTurns: 0,
  bendEnvelope: [
    [0.4, 0],
    [0.45, 0.11],
    [0.5, 0.17],
    [0.55, 0.214],
    [0.6, 0.22],
    [0.65, 0.283],
    [0.7, 0.36],
    [0.75, 0.415],
    [0.8, 0.466],
    [0.85, 0.53],
    [0.9, 0.63],
    [0.95, 0.8],
    [1, 1],
  ],
};

export interface StrokeFrame {
  readonly angles: Float32Array;
  originX: number;
  originY: number;
}

function envelope(shape: StrokeShape, share: number): number {
  const table = shape.bendEnvelope;
  if (share <= table[0][0]) return 0;
  const last = table[table.length - 1];
  if (share >= last[0])
    return (
      last[1] +
      (share - last[0]) *
        ((last[1] - table[table.length - 2][1]) / (last[0] - table[table.length - 2][0]))
    );
  let k = 0;
  while (share > table[k + 1][0]) k++;
  const t = (share - table[k][0]) / (table[k + 1][0] - table[k][0]);
  return table[k][1] + (table[k + 1][1] - table[k][1]) * t;
}

export class StrokePose {
  readonly frame: StrokeFrame;
  private readonly shape: StrokeShape;
  private readonly shares: readonly number[];
  private readonly lengthM: number;
  private readonly bendM: number;
  private readonly heights: Float32Array;

  constructor(shape: StrokeShape, jointShares: readonly number[], lengthM: number) {
    this.shape = shape;
    this.shares = jointShares;
    this.lengthM = lengthM;
    this.frame = { angles: new Float32Array(jointShares.length), originX: 0, originY: 0 };
    this.heights = new Float32Array(jointShares.length + 1);
    this.bendM = this.calibrate();
  }

  height(share: number, phase: number, bendM = this.bendM): number {
    const { shape, lengthM } = this;
    const turn = FULL_TURN * phase;
    const rock = shape.rockAmplitudeRad * Math.cos(turn);
    const rocking = -(share - shape.pivotShare) * lengthM * Math.tan(rock);
    const heave = -shape.heaveAmplitudeM * Math.cos(turn + shape.heaveLeadRad);
    const tipTravel = (shape.tipShare - share) / shape.wavelengthShare;
    const wave = Math.cos(turn + FULL_TURN * (tipTravel - shape.tailLagTurns) + Math.PI);
    return rocking + heave + bendM * envelope(shape, share) * wave;
  }

  surge(phase: number): number {
    const turn = FULL_TURN * phase;
    const { surgeAmplitudeM, surgeSecondShare } = this.shape;
    return -surgeAmplitudeM * (Math.cos(turn) + surgeSecondShare * Math.cos(2 * turn));
  }

  apply(phase: number): StrokeFrame {
    const { shares, lengthM, heights, frame } = this;
    for (let joint = 0; joint < shares.length; joint++)
      heights[joint] = this.height(shares[joint], phase);
    heights[shares.length] = this.height(1, phase);
    for (let bone = FRONT_BONE; bone < shares.length; bone++) {
      const run = ((bone + 1 < shares.length ? shares[bone + 1] : 1) - shares[bone]) * lengthM;
      const end = bone + 1 < shares.length ? heights[bone + 1] : heights[shares.length];
      frame.angles[bone] = Math.atan2(heights[bone] - end, run);
    }
    frame.angles[HEAD_BONE] = frame.angles[FRONT_BONE];
    frame.originX = this.surge(phase);
    frame.originY = heights[FRONT_BONE];
    return frame;
  }

  private tipSpan(bendM: number): number {
    let low = Infinity;
    let high = -Infinity;
    for (let step = 0; step < CALIBRATION_STEPS; step++) {
      const value = this.height(this.shape.tipShare, step / CALIBRATION_STEPS, bendM);
      low = Math.min(low, value);
      high = Math.max(high, value);
    }
    return high - low;
  }

  private calibrate(): number {
    const target = this.shape.tipPeakToPeakShare * this.lengthM;
    let low = 0;
    let high = target;
    for (let round = 0; round < CALIBRATION_ROUNDS; round++) {
      const middle = (low + high) / 2;
      if (this.tipSpan(middle) < target) low = middle;
      else high = middle;
    }
    return (low + high) / 2;
  }
}
