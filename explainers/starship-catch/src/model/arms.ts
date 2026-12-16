import { lerp, smoothstep } from '@core/math';
import type { ArmsReading } from '../ids';
import {
  ARM_CLOSED_S,
  ARM_CLOSE_START_S,
  PUSHER_END_S,
  PUSHER_START_S,
  SETTLE_S,
  SETTLE_TRAVEL_M,
} from './constants';
import { CATCH } from './layout';
import { ORBIT, ORBIT_GAP, boosterTime, orbitShare, shipTime } from './phases';

const REOPEN_END = 0.65;
const RETRACT_END = 0.5;

export function settleAt(time: number): number {
  return SETTLE_TRAVEL_M * smoothstep(time, 0, SETTLE_S);
}

function catchArms(time: number, beamTop: number): ArmsReading {
  return {
    beamTop,
    open: 1 - smoothstep(time, ARM_CLOSE_START_S, ARM_CLOSED_S),
    pusher: smoothstep(time, PUSHER_START_S, PUSHER_END_S),
    sled: settleAt(time),
  };
}

function orbitArms(share: number): ArmsReading {
  return {
    beamTop: lerp(CATCH.boosterBeamTop, CATCH.shipBeamTop, smoothstep(share, ORBIT_GAP.from, 1)),
    open: smoothstep(share, ORBIT_GAP.from, REOPEN_END),
    pusher: 1 - smoothstep(share, ORBIT_GAP.from, RETRACT_END),
    sled: SETTLE_TRAVEL_M * (1 - smoothstep(share, ORBIT_GAP.from, RETRACT_END)),
  };
}

export function armsAt(phase: number): ArmsReading {
  if (phase < ORBIT.start) return catchArms(boosterTime(phase), CATCH.boosterBeamTop);
  const share = orbitShare(phase);
  if (share < 1) return orbitArms(share);
  return catchArms(shipTime(phase), CATCH.shipBeamTop);
}
