import { FULL_TURN, clamp, lerp, smoothstep, toRadians } from '@core/math';
import type { ArmStance, PlanOffset, RiderStance } from '../ids';
import { CRUISE_MS, MOTOR_STOP_S } from './constants';

export interface StanceInput {
  readonly time: number;
  readonly shift: PlanOffset;
  readonly load: number;
  readonly speed: number;
  readonly tilt: number;
  readonly earlierTilt: number;
  readonly roll: number;
  readonly motorStopped: boolean;
  readonly liftOff: number;
  readonly touchdown: number;
}

interface Gaze {
  readonly at: number;
  readonly yaw: number;
  readonly down: number;
}

export const TILT_LAG_S = 0.45;
const GAZE_TURN_S = 0.7;
const GOLDEN = 0.618;

const KNEE = {
  base: toRadians(44),
  perLoad: toRadians(3) / 0.05,
  brace: toRadians(10),
  perTilt: 0.9,
  cruise: toRadians(5),
  touchdown: toRadians(14),
  alarm: toRadians(12),
  relief: toRadians(10),
  drift: toRadians(2.4),
} as const;
const HIP = {
  base: toRadians(34),
  perCrouch: 0.4,
  drift: toRadians(1.4),
  breath: toRadians(0.7),
} as const;
const LEAN = {
  upright: 0.45,
  lag: 1,
  wind: toRadians(2.5),
  drift: toRadians(2.4),
} as const;
const ARM = {
  out: toRadians(36),
  flex: toRadians(24),
  bend: toRadians(42),
  reach: toRadians(6),
  drift: toRadians(8),
  level: 0.9,
  perLag: 2,
  liftOff: toRadians(10),
  touchdown: toRadians(18),
  alarm: toRadians(28),
} as const;
const TORSO = { yaw: toRadians(20), drift: toRadians(2.5), gaze: 0.2, gazeYaw: 52 } as const;
const HEAD = { level: 0.85, drift: toRadians(1.5) } as const;
const ANKLE = toRadians(12);
const SHIFT_FULL_M = 0.04;
const CALM = 0.4;
const IMPACT_PEAK_S = 0.3;
const ALARM_PEAK_S = 0.45;

const GAZES: readonly Gaze[] = [
  { at: 0, yaw: 40, down: 26 },
  { at: 1.8, yaw: 56, down: 8 },
  { at: 3.2, yaw: 46, down: 24 },
  { at: 5.4, yaw: 58, down: 7 },
  { at: 9.8, yaw: 40, down: 5 },
  { at: 12.4, yaw: 50, down: 18 },
  { at: 14.6, yaw: 60, down: 5 },
  { at: 26.5, yaw: 42, down: 4 },
  { at: 29.2, yaw: 60, down: 6 },
  { at: 36.5, yaw: 54, down: 17 },
  { at: 38.4, yaw: 60, down: 5 },
  { at: 45, yaw: 46, down: 3 },
  { at: 47.5, yaw: 60, down: 8 },
  { at: 56, yaw: 54, down: 22 },
  { at: 60.5, yaw: 46, down: 32 },
  { at: 65, yaw: 56, down: 12 },
  { at: 66.8, yaw: 38, down: 6 },
];
const MOTOR_GLANCE = { yaw: 48, down: 34, from: 0.35, to: 2.6 } as const;

function drift(time: number, period: number, phase: number): number {
  return (
    0.6 * Math.sin((FULL_TURN * time) / period + phase) +
    0.4 * Math.sin((FULL_TURN * time) / (period * GOLDEN) + 1.7 * phase)
  );
}

function pulse(since: number, peak: number): number {
  if (since <= 0) return 0;
  const ratio = since / peak;
  return ratio * ratio * Math.exp(2 * (1 - ratio));
}

function bump(time: number, centre: number, half: number): number {
  return 1 - smoothstep(Math.abs(time - centre), 0, half);
}

function gazeAt(time: number, stoppedShare: number): readonly [yaw: number, down: number] {
  let yaw = GAZES[0].yaw;
  let down = GAZES[0].down;
  for (const gaze of GAZES) {
    if (time <= gaze.at) break;
    const turn = smoothstep(time, gaze.at, gaze.at + GAZE_TURN_S);
    yaw = lerp(yaw, gaze.yaw, turn);
    down = lerp(down, gaze.down, turn);
  }
  return [lerp(yaw, MOTOR_GLANCE.yaw, stoppedShare), lerp(down, MOTOR_GLANCE.down, stoppedShare)];
}

function motorGlance(time: number, motorStopped: boolean): number {
  if (!motorStopped) return 0;
  const since = time - MOTOR_STOP_S;
  const { from, to } = MOTOR_GLANCE;
  return (
    smoothstep(since, from, from + GAZE_TURN_S) * (1 - smoothstep(since, to, to + GAZE_TURN_S))
  );
}

export function stanceAt(input: StanceInput): RiderStance {
  const { time, shift, tilt, roll, motorStopped } = input;
  const alarm = motorStopped ? pulse(time - MOTOR_STOP_S, ALARM_PEAK_S) : 0;
  const airborne = smoothstep(time, input.liftOff, input.liftOff + 1.5);
  const landed = smoothstep(time, input.touchdown, input.touchdown + 1.5);
  const activity = lerp(CALM, 1, airborne * (1 - landed));
  const wind = (input.speed / CRUISE_MS) ** 2;
  const lifting = bump(time, input.liftOff, 1.4);
  const impact = pulse(time - input.touchdown, IMPACT_PEAK_S);
  const lagging = tilt - input.earlierTilt;
  const crouch =
    KNEE.perLoad * Math.max(input.load - 1, 0) +
    KNEE.brace * (lifting + bump(time, input.touchdown - 0.5, 2)) +
    KNEE.perTilt * Math.abs(tilt) +
    KNEE.cruise * wind +
    KNEE.touchdown * impact +
    KNEE.alarm * alarm -
    KNEE.relief * smoothstep(time, input.touchdown + 1, input.touchdown + 3) +
    KNEE.drift * activity * drift(time, 4.3, 0.4);
  const [gazeYaw, gazeDown] = gazeAt(time, motorGlance(time, motorStopped));
  const torsoYaw =
    TORSO.yaw +
    TORSO.gaze * toRadians(gazeYaw - TORSO.gazeYaw) +
    TORSO.drift * activity * drift(time, 6.1, 2.2);
  const reach = ARM.reach * clamp(Math.hypot(shift[0], shift[1]) / SHIFT_FULL_M, 0, 1);
  const raise =
    ARM.out +
    reach +
    ARM.perLag * Math.abs(lagging) +
    ARM.liftOff * lifting +
    ARM.touchdown * impact +
    ARM.alarm * alarm;
  const arm = (nose: number, phase: number): ArmStance => ({
    out: raise + nose * ARM.level * tilt + ARM.drift * activity * drift(time, 3.7, phase),
    flex: ARM.flex + ARM.drift * activity * drift(time, 4.9, phase + 1.1),
    bend: ARM.bend + ARM.drift * activity * drift(time, 5.3, phase + 2.6) - reach,
  });
  return {
    shift,
    knee: KNEE.base + crouch,
    hip:
      HIP.base +
      HIP.perCrouch * crouch +
      HIP.drift * activity * drift(time, 5.7, 1.3) +
      HIP.breath * Math.sin((FULL_TURN * time) / 3.4),
    ankle: ANKLE,
    lean:
      LEAN.wind * wind -
      LEAN.upright * tilt -
      LEAN.lag * lagging +
      LEAN.drift * activity * drift(time, 4.7, 3.1),
    torsoYaw,
    arms: { left: arm(1, 0.3), right: arm(-1, 2.9) },
    head: {
      yaw: toRadians(gazeYaw) + HEAD.drift * drift(time, 7.3, 0.9),
      down: toRadians(gazeDown) + HEAD.drift * drift(time, 3.9, 2.4),
      levelTilt: HEAD.level * tilt,
      levelRoll: HEAD.level * roll,
    },
  };
}
