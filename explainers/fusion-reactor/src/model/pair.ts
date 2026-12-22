import { FULL_TURN, clamp, lerp, toRadians, wrapInto } from '@core/math';
import type {
  CentrePoint,
  ChargeId,
  ChargeReading,
  PairPath,
  PairReading,
  Point,
  ShotChoices,
} from '../ids';
import { cylinderPoint, ringPoint, sectionPoint } from './geometry';
import { HELD_LAPS, STEPS_PER_LAP, followPair } from './pairPath';
import { effectiveTwist } from './shot';

export const LAPS_PER_UNIT = 2.5;
export const GYRO_TURNS_PER_LAP = 30;
export const GYRO_RADIUS_M: Readonly<Record<ChargeId, number>> = { ion: 0.06, electron: 0.025 };

const WALL_WAIT_LAPS = 0.6;
const RISING_CYCLE_LAPS = 4;
const FADE_LAPS = 0.3;
const HOLDS_FROM_TWIST = 0.1575;
const CYCLE_CHANGE_FADE_TWIST = 0.008;
const LAST_CONTACT_GLOW = 0.4;
const START_PHI = toRadians(200);
const TRAVEL: Readonly<Record<ChargeId, 1 | -1>> = { ion: 1, electron: -1 };

export function particleLaps(phase: number): number {
  return LAPS_PER_UNIT * phase;
}

function centreAt({ centres }: PairPath, lap: number): CentrePoint {
  const at = clamp(lap * STEPS_PER_LAP, 0, centres.length - 1);
  const from = centres[Math.floor(at)];
  const to = centres[Math.ceil(at)];
  const share = at - Math.floor(at);
  return {
    outward: lerp(from.outward, to.outward, share),
    up: lerp(from.up, to.up, share),
  };
}

function polar(charge: ChargeId, path: PairPath, lap: number) {
  const { outward, up } = centreAt(path, lap);
  const direction = TRAVEL[charge];
  return {
    rho: Math.hypot(outward, up),
    theta: Math.atan2(up * direction, outward),
    phi: START_PHI + direction * FULL_TURN * Math.min(lap, path.laps),
  };
}

export function guidingCentre(charge: ChargeId, path: PairPath, lap: number): Point {
  const { rho, theta, phi } = polar(charge, path, lap);
  return ringPoint(rho, theta, phi);
}

export function chargePoint(charge: ChargeId, path: PairPath, lap: number): Point {
  const { rho, theta, phi } = polar(charge, path, lap);
  const { radius, y } = sectionPoint(rho, theta);
  const turn = FULL_TURN * GYRO_TURNS_PER_LAP * Math.min(lap, path.laps);
  const reach = GYRO_RADIUS_M[charge];
  return cylinderPoint(
    radius + reach * Math.cos(turn),
    y + TRAVEL[charge] * reach * Math.sin(turn),
    phi,
  );
}

function cycleLaps(path: PairPath, choices: ShotChoices): number {
  if (path.outcome === 'held') return HELD_LAPS;
  return choices.twist === null ? RISING_CYCLE_LAPS : path.laps + WALL_WAIT_LAPS;
}

function strengthAt(lap: number, cycle: number): number {
  return clamp(Math.min(lap, cycle - lap) / FADE_LAPS, 0, 1);
}

function cycleChangeFade(twist: number, choices: ShotChoices): number {
  if (choices.twist !== null) return 1;
  return clamp(Math.abs(twist - HOLDS_FROM_TWIST) / CYCLE_CHANGE_FADE_TWIST, 0, 1);
}

function contactGlowAt(path: PairPath, lap: number, cycle: number): number {
  if (path.outcome === 'held' || lap < path.laps) return 0;
  return lerp(1, LAST_CONTACT_GLOW, (lap - path.laps) / (cycle - path.laps));
}

function chargeReading(charge: ChargeId, path: PairPath, lap: number): ChargeReading {
  const contact = path.outcome === 'held' ? null : guidingCentre(charge, path, path.laps);
  return { position: chargePoint(charge, path, lap), contact };
}

export function pairAt(phase: number, choices: ShotChoices): PairReading {
  const twist = effectiveTwist(phase, choices);
  const path = followPair(twist);
  const cycle = cycleLaps(path, choices);
  const lap = wrapInto(particleLaps(phase), cycle);
  return {
    path,
    lap,
    strength: strengthAt(lap, cycle) * cycleChangeFade(twist, choices),
    contactGlow: contactGlowAt(path, lap, cycle),
    ion: chargeReading('ion', path, lap),
    electron: chargeReading('electron', path, lap),
  };
}
