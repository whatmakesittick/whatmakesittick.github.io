import { at, meanLine } from './centerline.ts';
import type { Point2 } from './centerline.ts';

const AMPLITUDE_SAMPLES = 20;
const BEND_START_SHARE = 0.1;
const DEGREES = 180 / Math.PI;

export interface StrokeReport {
  readonly notchPeakToPeak: number;
  readonly amplitudeAlong: readonly (readonly [share: number, peakToPeak: number])[];
  readonly bendStartsAt: number;
  readonly headRockDeg: number;
  readonly wavelengthShare: number;
}

function firstHarmonicPhase(values: readonly number[]): number {
  let re = 0;
  let im = 0;
  values.forEach((value, k) => {
    const angle = (2 * Math.PI * k) / values.length;
    re += value * Math.cos(angle);
    im -= value * Math.sin(angle);
  });
  return Math.atan2(im, re);
}

function unwrap(phases: readonly number[]): number[] {
  const out = [phases[0]];
  for (let k = 1; k < phases.length; k++) {
    let value = phases[k];
    while (value - out[k - 1] > Math.PI) value -= 2 * Math.PI;
    while (value - out[k - 1] < -Math.PI) value += 2 * Math.PI;
    out.push(value);
  }
  return out;
}

export function analyseStroke(
  lines: readonly (readonly Point2[])[],
  headAngles: readonly number[],
  lengthM: number,
): StrokeReport {
  const mean = meanLine(lines);
  const shares = Array.from({ length: AMPLITUDE_SAMPLES + 1 }, (_, k) => k / AMPLITUDE_SAMPLES);
  const offsets = shares.map((share) => lines.map((line) => at(line, share).y - at(mean, share).y));
  const amplitudeAlong = shares.map(
    (share, k) => [share, (Math.max(...offsets[k]) - Math.min(...offsets[k])) / lengthM] as const,
  );
  const notch = amplitudeAlong[amplitudeAlong.length - 1][1];
  const minimum = Math.min(...amplitudeAlong.map(([, value]) => value));
  const start = amplitudeAlong.find(
    ([share, value]) => share > 0.3 && value - minimum > BEND_START_SHARE * (notch - minimum),
  );
  const tail = shares.map((share, k) => [share, firstHarmonicPhase(offsets[k])] as const);
  const rear = tail.filter(([share]) => share >= 0.6);
  const phases = unwrap(rear.map(([, phase]) => phase));
  const spanShares = rear[rear.length - 1][0] - rear[0][0];
  const phaseRun = Math.abs(phases[phases.length - 1] - phases[0]);
  return {
    notchPeakToPeak: notch,
    amplitudeAlong,
    bendStartsAt: start ? start[0] : Number.NaN,
    headRockDeg: ((Math.max(...headAngles) - Math.min(...headAngles)) / 2) * DEGREES,
    wavelengthShare:
      phaseRun > 0 ? (2 * Math.PI * spanShares) / phaseRun : Number.POSITIVE_INFINITY,
  };
}
