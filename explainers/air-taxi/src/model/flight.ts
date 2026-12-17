import type { FlightReading, MomentId, PropellerSetId } from '../ids';
import { STATION_IDS } from '../ids';
import { earlyTiltAt } from './earlyTilt';
import { propellerPush, wingShareAt } from './forces';
import {
  CYCLE_SECONDS,
  LANDING_RPM,
  SPIN_UP_RPM,
  clockAt,
  distanceAt,
  motionAt,
  phaseAt,
  timeLapseAt,
} from './motion';
import { deckAt, worldX } from './route';
import { CG_ABOVE_WHEELS_M, KMH_PER_KNOT } from './scale';
import { FEATHERED_PITCH_DEG, THRUST_SHARES, isStopped, rpmForShare, yawTrimFor } from './thrust';

export const MOMENTS: Readonly<Record<MomentId, number>> = {
  liftOff: 6,
  tiltStart: 16,
  halfOnWing: 44.45,
  propsForward: 60,
  propsSlow: 72.05,
  timeLapse: 74,
  tiltBack: 90,
  approachStart: 102,
  hoverAgain: 159,
  touchdown: 164,
};

export function airborneShare(phase: number): number {
  if (phase >= MOMENTS.liftOff && phase <= MOMENTS.touchdown) return 1;
  const liftRpm = phase < MOMENTS.liftOff ? SPIN_UP_RPM : LANDING_RPM;
  return Math.min(1, (motionAt(phase).rpm / liftRpm) ** 2);
}

export function flightAt(
  phase: number,
  propellers: PropellerSetId,
  earlyTiltDeg: number,
): FlightReading {
  const clamped = Math.min(Math.max(phase, 0), CYCLE_SECONDS);
  const motion = motionAt(clamped);
  const wing = wingShareAt(motion.knots);
  const propUp = 1 - wing;
  const normal = propellerPush(propUp, motion.tilt);
  const early = earlyTiltAt({
    phase: clamped,
    tiltDeg: motion.tilt,
    wing,
    propUp,
    height: motion.height,
    advanceDeg: earlyTiltDeg,
  });
  const changed = early.tiltEffective !== motion.tilt;
  const lifted = airborneShare(clamped);
  const up = (changed ? early.up : normal.up) * lifted;
  const forward = (changed ? early.forward : normal.forward) * lifted;
  const ground = (1 - wing) * (1 - lifted);
  const heldUp = Math.min(1, wing + up + ground);
  const shares = THRUST_SHARES[propellers];
  const height = motion.height - early.sink;
  return {
    phase: phaseAt(clamped),
    clock: clockAt(clamped),
    timeLapse: timeLapseAt(clamped),
    knots: motion.knots,
    kmh: motion.knots * KMH_PER_KNOT,
    tilt: motion.tilt,
    tiltEffective: early.tiltEffective,
    podTilt: STATION_IDS.map((id) => early.tiltEffective + yawTrimFor(id, propellers, up)),
    rpm: STATION_IDS.map((id, i) =>
      isStopped(propellers, id) ? 0 : rpmForShare(motion.rpm, shares[i]),
    ),
    bladePitch: STATION_IDS.map((id) =>
      isStopped(propellers, id) ? FEATHERED_PITCH_DEG : motion.pitch,
    ),
    stopped: STATION_IDS.map((id) => isStopped(propellers, id)),
    shares,
    height,
    sink: early.sink,
    distance: distanceAt(clamped),
    worldX: worldX(clamped),
    worldY: deckAt(clamped) + height + CG_ABOVE_WHEELS_M,
    wingShare: wing,
    forces: {
      weight: 1,
      wing,
      ground,
      propUp: up,
      propForward: forward,
      propTotal: Math.hypot(up, forward),
      heldUp,
      shortfall: 1 - heldUp,
    },
  };
}
