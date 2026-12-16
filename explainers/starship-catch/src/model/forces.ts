import type { ForceReading } from '../ids';
import { BOOSTER_STEPS, boosterDecelAt, boosterPathAngleAt, boosterSpeedAt } from './booster';
import { G } from './constants';
import { ORBIT, boosterTime, inOrbit, shipTime } from './phases';
import { SHIP_FLOP_KMH, SHIP_PROFILE, SHIP_STEPS, shipDecelAt, shipSpeedAt } from './ship';
import { fromKmh } from './scale';

const WEIGHT = 1;
const ARM_SHARE = 0.5;
const BEFORE_RELIGHT_S = 1e-3;

const NONE: ForceReading = { weight: WEIGHT, air: 0, engines: 0, arms: 0 };
const HANGING: ForceReading = { weight: WEIGHT, air: 0, engines: 0, arms: ARM_SHARE };

function totalAlongPath(decel: number, pathAngle: number): number {
  return (decel + G * Math.cos(pathAngle)) / G;
}

function boosterTotal(time: number): number {
  return totalAlongPath(boosterDecelAt(time), boosterPathAngleAt(time));
}

const RELIGHT_TIME = BOOSTER_STEPS.relight - BEFORE_RELIGHT_S;
export const AIR_AT_RELIGHT = boosterTotal(RELIGHT_TIME);
const RELIGHT_SPEED = boosterSpeedAt(RELIGHT_TIME);
const FLOP_SPEED = fromKmh(SHIP_FLOP_KMH);

function split(total: number, air: number): ForceReading {
  return { weight: WEIGHT, air, engines: Math.max(0, total - air), arms: 0 };
}

function boosterForces(time: number): ForceReading {
  if (time >= 0) return HANGING;
  const total = boosterTotal(time);
  if (time < BOOSTER_STEPS.relight) return { ...NONE, air: total };
  return split(total, AIR_AT_RELIGHT * (boosterSpeedAt(time) / RELIGHT_SPEED) ** 2);
}

function shipForces(time: number): ForceReading {
  if (time >= 0) return HANGING;
  const total = totalAlongPath(shipDecelAt(time), SHIP_PROFILE.angleAt(time));
  if (time < SHIP_STEPS.burn) return { ...NONE, air: total };
  return split(total, (shipSpeedAt(time) / FLOP_SPEED) ** 2);
}

export function forcesAt(phase: number): ForceReading {
  if (phase < ORBIT.start) return boosterForces(boosterTime(phase));
  if (inOrbit(phase)) return NONE;
  return shipForces(shipTime(phase));
}
