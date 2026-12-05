import { lerp, smoothstep, toRadians } from '@core/math';
import { burstAt } from './chases';
import { ASCENT_S, DESCENT_S, HUNT_S, PHASE_SECONDS } from './timeMap';

export const DESCENT_RAMP_IN_S = 30;
export const DESCENT_RAMP_OUT_S = 60;
export const ASCENT_RAMP_IN_S = 25;
export const ASCENT_RAMP_OUT_S = 20;
export const DESCENT_PITCH_DEG = 55;
export const ASCENT_PITCH_DEG = 59;
export const HUNT_START_DEPTH_M = 650;
export const HUNT_END_DEPTH_M = 670;
export const HUNT_DEEP_AMPLITUDE_M = 184;
export const HUNT_WIGGLE_AMPLITUDE_M = 8;
export const HUNT_WIGGLE_CYCLES = 6;
export const HUNT_SPEED_MS = 0.8;
export const BURST_SPEED_GAIN_MS = 0.9;
export const PITCH_SPEED_FLOOR_MS = 0.3;
export const HEADING_MEANDER_DEG = 25;
export const HEADING_MEANDER_CYCLES = 2;

const HUNT_DRIFT_M = HUNT_END_DEPTH_M - HUNT_START_DEPTH_M;

function ramped(share: number): number {
  return share * share * share - (share * share * share * share) / 2;
}

function huntDepthAtShare(share: number): number {
  const arch = Math.sin(Math.PI * share);
  const wiggle = Math.sin(2 * Math.PI * HUNT_WIGGLE_CYCLES * share);
  return (
    HUNT_START_DEPTH_M +
    HUNT_DRIFT_M * share +
    HUNT_DEEP_AMPLITUDE_M * arch +
    HUNT_WIGGLE_AMPLITUDE_M * arch * wiggle
  );
}

function huntRateAtShare(share: number): number {
  const arch = Math.sin(Math.PI * share);
  const archRate = Math.PI * Math.cos(Math.PI * share);
  const wiggleAngle = 2 * Math.PI * HUNT_WIGGLE_CYCLES * share;
  const wiggle = Math.sin(wiggleAngle);
  const wiggleRate = 2 * Math.PI * HUNT_WIGGLE_CYCLES * Math.cos(wiggleAngle);
  const perShare =
    HUNT_DRIFT_M +
    HUNT_DEEP_AMPLITUDE_M * archRate +
    HUNT_WIGGLE_AMPLITUDE_M * (archRate * wiggle + arch * wiggleRate);
  return perShare / HUNT_S;
}

export const HUNT_ENTRY_RATE_MS = huntRateAtShare(0);
export const HUNT_EXIT_RISE_MS = -huntRateAtShare(1);

export const DESCENT_RATE_MS =
  (HUNT_START_DEPTH_M - (HUNT_ENTRY_RATE_MS * DESCENT_RAMP_OUT_S) / 2) /
  (DESCENT_S - (DESCENT_RAMP_IN_S + DESCENT_RAMP_OUT_S) / 2);
export const DESCENT_SPEED_MS = DESCENT_RATE_MS / Math.sin(toRadians(DESCENT_PITCH_DEG));

export const ASCENT_RATE_MS =
  (HUNT_END_DEPTH_M - (HUNT_EXIT_RISE_MS * ASCENT_RAMP_IN_S) / 2) /
  (ASCENT_S - (ASCENT_RAMP_IN_S + ASCENT_RAMP_OUT_S) / 2);
export const ASCENT_SPEED_MS = ASCENT_RATE_MS / Math.sin(toRadians(ASCENT_PITCH_DEG));

function descentDepth(tau: number): number {
  const rate = DESCENT_RATE_MS;
  const rampIn = DESCENT_RAMP_IN_S;
  const rampOut = DESCENT_RAMP_OUT_S;
  if (tau < rampIn) return rate * rampIn * ramped(tau / rampIn);
  const outStart = DESCENT_S - rampOut;
  if (tau < outStart) return (rate * rampIn) / 2 + rate * (tau - rampIn);
  const before = (rate * rampIn) / 2 + rate * (outStart - rampIn);
  const sigma = tau - outStart;
  return before + rate * sigma + (HUNT_ENTRY_RATE_MS - rate) * rampOut * ramped(sigma / rampOut);
}

function descentRate(tau: number): number {
  if (tau < DESCENT_RAMP_IN_S) return DESCENT_RATE_MS * smoothstep(tau / DESCENT_RAMP_IN_S);
  const outStart = DESCENT_S - DESCENT_RAMP_OUT_S;
  if (tau < outStart) return DESCENT_RATE_MS;
  return lerp(
    DESCENT_RATE_MS,
    HUNT_ENTRY_RATE_MS,
    smoothstep((tau - outStart) / DESCENT_RAMP_OUT_S),
  );
}

function ascentRise(tau: number): number {
  const rampIn = ASCENT_RAMP_IN_S;
  const outStart = ASCENT_S - ASCENT_RAMP_OUT_S;
  if (tau < rampIn) return lerp(HUNT_EXIT_RISE_MS, ASCENT_RATE_MS, smoothstep(tau / rampIn));
  if (tau < outStart) return ASCENT_RATE_MS;
  return ASCENT_RATE_MS * (1 - smoothstep((tau - outStart) / ASCENT_RAMP_OUT_S));
}

function ascentDepth(tau: number): number {
  const rate = ASCENT_RATE_MS;
  const rampIn = ASCENT_RAMP_IN_S;
  const rampOut = ASCENT_RAMP_OUT_S;
  const outStart = ASCENT_S - rampOut;
  const risen = (() => {
    if (tau < rampIn) {
      return HUNT_EXIT_RISE_MS * tau + (rate - HUNT_EXIT_RISE_MS) * rampIn * ramped(tau / rampIn);
    }
    const afterIn = (HUNT_EXIT_RISE_MS * rampIn + rate * rampIn) / 2;
    if (tau < outStart) return afterIn + rate * (tau - rampIn);
    const sigma = tau - outStart;
    return (
      afterIn + rate * (outStart - rampIn) + rate * sigma - rate * rampOut * ramped(sigma / rampOut)
    );
  })();
  return HUNT_END_DEPTH_M - risen;
}

export function depthAt(seconds: number): number {
  const { descend, hunt, ascend } = PHASE_SECONDS;
  if (seconds < descend.start) return 0;
  if (seconds < hunt.start) return descentDepth(seconds - descend.start);
  if (seconds < ascend.start) return huntDepthAtShare((seconds - hunt.start) / HUNT_S);
  return ascentDepth(seconds - ascend.start);
}

export function verticalSpeedAt(seconds: number): number {
  const { descend, hunt, ascend } = PHASE_SECONDS;
  if (seconds < descend.start) return 0;
  if (seconds < hunt.start) return descentRate(seconds - descend.start);
  if (seconds < ascend.start) return huntRateAtShare((seconds - hunt.start) / HUNT_S);
  return -ascentRise(seconds - ascend.start);
}

export function speedAt(seconds: number): number {
  const { descend, hunt, ascend } = PHASE_SECONDS;
  if (seconds < descend.start) return 0;
  if (seconds < hunt.start) {
    const tau = seconds - descend.start;
    if (tau < DESCENT_RAMP_IN_S) return DESCENT_SPEED_MS * smoothstep(tau / DESCENT_RAMP_IN_S);
    const outStart = DESCENT_S - DESCENT_RAMP_OUT_S;
    if (tau < outStart) return DESCENT_SPEED_MS;
    return lerp(DESCENT_SPEED_MS, HUNT_SPEED_MS, smoothstep((tau - outStart) / DESCENT_RAMP_OUT_S));
  }
  if (seconds < ascend.start) return HUNT_SPEED_MS + BURST_SPEED_GAIN_MS * burstAt(seconds);
  const tau = seconds - ascend.start;
  const outStart = ASCENT_S - ASCENT_RAMP_OUT_S;
  if (tau < ASCENT_RAMP_IN_S) {
    return lerp(HUNT_SPEED_MS, ASCENT_SPEED_MS, smoothstep(tau / ASCENT_RAMP_IN_S));
  }
  if (tau < outStart) return ASCENT_SPEED_MS;
  return ASCENT_SPEED_MS * (1 - smoothstep((tau - outStart) / ASCENT_RAMP_OUT_S));
}

export function pitchAt(seconds: number): number {
  const ratio = -verticalSpeedAt(seconds) / Math.max(speedAt(seconds), PITCH_SPEED_FLOOR_MS);
  return Math.asin(Math.max(-1, Math.min(1, ratio)));
}

export function headingAt(seconds: number): number {
  const { hunt } = PHASE_SECONDS;
  if (seconds <= hunt.start || seconds >= hunt.end) return 0;
  const share = (seconds - hunt.start) / HUNT_S;
  return (
    toRadians(HEADING_MEANDER_DEG) *
    Math.sin(Math.PI * share) *
    Math.sin(2 * Math.PI * HEADING_MEANDER_CYCLES * share)
  );
}
