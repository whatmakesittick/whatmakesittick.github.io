import { smoothstep, toRadians } from '@core/math';
import { thrustAlongAxis } from './forces';

export const EARLY_TILT_MAX_DEG = 40;
export const EARLY_TILT_STEP_DEG = 1;
export const EARLY_TILT_WINDOW_S = [16, 60] as const;
export const SINK_MAX_M = 15;
export const SINK_HEIGHT_SHARE = 0.5;
export const SHORTFALL_FOR_FULL_SINK = 0.5;

export interface EarlyTiltReading {
  readonly tiltEffective: number;
  readonly up: number;
  readonly forward: number;
  readonly heldUp: number;
  readonly shortfall: number;
  readonly sink: number;
}

export interface EarlyTiltInput {
  readonly phase: number;
  readonly tiltDeg: number;
  readonly wing: number;
  readonly propUp: number;
  readonly height: number;
  readonly advanceDeg: number;
}

export function earlyTiltActive(phase: number, advanceDeg: number): boolean {
  const [start, end] = EARLY_TILT_WINDOW_S;
  return advanceDeg > 0 && phase >= start && phase <= end;
}

export function earlyTiltAt({
  phase,
  tiltDeg,
  wing,
  propUp,
  height,
  advanceDeg,
}: EarlyTiltInput): EarlyTiltReading {
  const thrust = thrustAlongAxis(propUp, tiltDeg);
  const advance = earlyTiltActive(phase, advanceDeg) ? Math.min(advanceDeg, EARLY_TILT_MAX_DEG) : 0;
  const tiltEffective = Math.max(0, tiltDeg - advance);
  const angle = toRadians(tiltEffective);
  const up = advance > 0 ? thrust * Math.sin(angle) : propUp;
  const forward = thrust * Math.cos(angle);
  const heldUp = Math.min(1, wing + up);
  const shortfall = 1 - heldUp;
  const sink = Math.min(
    SINK_MAX_M * smoothstep(shortfall, 0, SHORTFALL_FOR_FULL_SINK),
    SINK_HEIGHT_SHARE * height,
  );
  return { tiltEffective, up, forward, heldUp, shortfall, sink };
}
