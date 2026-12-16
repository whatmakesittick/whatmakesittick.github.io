import { lerp, smoothstep } from '@core/math';
import { BOOSTER_RUN } from './booster';
import { BOOSTER_CATCH_CLOCK_S, SHIP_CATCH_CLOCK_S } from './constants';
import { ORBIT, boosterTime, orbitShare, shipTime } from './phases';
import { SHIP_RUN } from './ship';

const SECONDS_PER_MINUTE = 60;
const SECONDS_PER_HOUR = 3600;

export interface ClockParts {
  hours: number;
  minutes: number;
  seconds: number;
}

export function clockAt(phase: number): number {
  if (phase < ORBIT.start) return BOOSTER_CATCH_CLOCK_S + boosterTime(phase);
  const share = orbitShare(phase);
  if (share >= 1) return SHIP_CATCH_CLOCK_S + shipTime(phase);
  return lerp(
    BOOSTER_CATCH_CLOCK_S + BOOSTER_RUN.end,
    SHIP_CATCH_CLOCK_S + SHIP_RUN.start,
    smoothstep(share, 0, 1),
  );
}

export function clockParts(totalSeconds: number): ClockParts {
  const whole = Math.floor(totalSeconds);
  return {
    hours: Math.floor(whole / SECONDS_PER_HOUR),
    minutes: Math.floor((whole % SECONDS_PER_HOUR) / SECONDS_PER_MINUTE),
    seconds: whole % SECONDS_PER_MINUTE,
  };
}
