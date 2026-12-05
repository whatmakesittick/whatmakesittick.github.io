import { lerp, smoothstep, wrapInto } from '@core/math';
import type { Gait } from '../ids';
import { burstAt } from './chases';
import { STROKE_BURST_PERIOD_SCALE, STROKE_PERIOD_S } from './motion';
import {
  ASCENT_RAMP_IN_S,
  ASCENT_RAMP_OUT_S,
  DESCENT_RAMP_IN_S,
  DESCENT_RAMP_OUT_S,
} from './profile';
import { ASCENT_S, DESCENT_S, PHASE_SECONDS } from './timeMap';

export const DESCENT_GLIDE_SHARE = 0.053;
export const ASCENT_GLIDE_SHARE = 0.377;
export const HUNT_GLIDE_SHARE = 0.35;
export const HUNT_AMPLITUDE = 0.6;
export const BURST_AMPLITUDE_GAIN = 0.9;
export const STROKES_PER_BOUT = 6;
export const GLIDE_EASE_S = 2.5;
export const BOUT_STROKING_S = STROKES_PER_BOUT * STROKE_PERIOD_S;

const REST: Gait = { amplitude: 0, glideShare: 1, periodS: STROKE_PERIOD_S, burst: 0 };
const DESCENT: Gait = {
  amplitude: 1,
  glideShare: DESCENT_GLIDE_SHARE,
  periodS: STROKE_PERIOD_S,
  burst: 0,
};
const ASCENT: Gait = {
  amplitude: 1,
  glideShare: ASCENT_GLIDE_SHARE,
  periodS: STROKE_PERIOD_S,
  burst: 0,
};

export function blendGait(from: Gait, to: Gait, share: number): Gait {
  return {
    amplitude: lerp(from.amplitude, to.amplitude, share),
    glideShare: lerp(from.glideShare, to.glideShare, share),
    periodS: lerp(from.periodS, to.periodS, share),
    burst: lerp(from.burst, to.burst, share),
  };
}

export function huntGait(burst: number): Gait {
  return {
    amplitude: HUNT_AMPLITUDE + BURST_AMPLITUDE_GAIN * burst,
    glideShare: HUNT_GLIDE_SHARE * (1 - burst),
    periodS: lerp(STROKE_PERIOD_S, STROKE_PERIOD_S * STROKE_BURST_PERIOD_SCALE, burst),
    burst,
  };
}

function descentGait(tau: number): Gait {
  if (tau < DESCENT_RAMP_IN_S) return blendGait(REST, DESCENT, smoothstep(tau / DESCENT_RAMP_IN_S));
  const outStart = DESCENT_S - DESCENT_RAMP_OUT_S;
  if (tau < outStart) return DESCENT;
  return blendGait(DESCENT, huntGait(0), smoothstep((tau - outStart) / DESCENT_RAMP_OUT_S));
}

function ascentGait(tau: number): Gait {
  if (tau < ASCENT_RAMP_IN_S) {
    return blendGait(huntGait(0), ASCENT, smoothstep(tau / ASCENT_RAMP_IN_S));
  }
  const outStart = ASCENT_S - ASCENT_RAMP_OUT_S;
  if (tau < outStart) return ASCENT;
  return blendGait(ASCENT, REST, smoothstep((tau - outStart) / ASCENT_RAMP_OUT_S));
}

export function gaitAt(seconds: number): Gait {
  const { descend, hunt, ascend } = PHASE_SECONDS;
  if (seconds < descend.start) return REST;
  if (seconds < hunt.start) return descentGait(seconds - descend.start);
  if (seconds < ascend.start) return huntGait(burstAt(seconds));
  return ascentGait(seconds - ascend.start);
}

export function boutLengthS(glideShare: number): number {
  return BOUT_STROKING_S / Math.max(1 - glideShare, Number.EPSILON);
}

export function glideEnvelope(boutSeconds: number, glideShare: number): number {
  if (glideShare >= 1) return 0;
  const length = boutLengthS(glideShare);
  const time = wrapInto(boutSeconds, length);
  const strokingEnd = length * (1 - glideShare);
  const down = smoothstep(time, strokingEnd - GLIDE_EASE_S, strokingEnd);
  const up = smoothstep(time, length - GLIDE_EASE_S, length);
  return glideShare <= 0 ? 1 : 1 - down * (1 - up);
}
