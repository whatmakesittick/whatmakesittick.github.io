import { lerp, smoothstep } from '@core/math';
import type { Point, RunReading, VehicleId, VehicleReading } from '../ids';
import { armsAt } from './arms';
import { BOOSTER_DESCENT, BOOSTER_RUN, boosterSpeedAt, boosterTiltAt } from './booster';
import { clockAt } from './clock';
import { SHIP_CATCH_CLOCK_S } from './constants';
import type { Descent } from './descent';
import { boosterThrottlesAt, litCount, shipThrottlesAt } from './engines';
import { forcesAt } from './forces';
import { CATCH } from './layout';
import { loadAt } from './load';
import { ORBIT, boosterTime, inOrbit, orbitShare, phaseAt, shipTime } from './phases';
import { SHIP_DESCENT, SHIP_RUN, flapsAt, shipSpeedAt, shipTiltAt } from './ship';

interface Motion {
  descent: Descent;
  speedAt(time: number): number;
  tiltAt(time: number): number;
  throttlesAt(time: number): number[];
  flapsAt(time: number): number;
}

const MOTIONS: Readonly<Record<VehicleId, Motion>> = {
  booster: {
    descent: BOOSTER_DESCENT,
    speedAt: boosterSpeedAt,
    tiltAt: boosterTiltAt,
    throttlesAt: boosterThrottlesAt,
    flapsAt: () => 0,
  },
  ship: {
    descent: SHIP_DESCENT,
    speedAt: shipSpeedAt,
    tiltAt: shipTiltAt,
    throttlesAt: shipThrottlesAt,
    flapsAt,
  },
};

function catchCentre(motion: Motion, time: number, beamTop: number, sled: number): Point {
  if (time >= 0) return [0, beamTop - sled, 0];
  return [motion.descent.offsetAt(time), beamTop + motion.descent.heightAt(time), 0];
}

export function vehicleReading(
  id: VehicleId,
  time: number,
  beamTop: number,
  sled = 0,
): VehicleReading {
  const motion = MOTIONS[id];
  const throttles = motion.throttlesAt(time);
  return {
    id,
    visible: true,
    catchCentre: catchCentre(motion, time, beamTop, sled),
    tilt: motion.tiltAt(time),
    speed: motion.speedAt(time),
    heightAboveArms: motion.descent.heightAt(time),
    timeToCatch: Math.max(0, -time),
    throttles,
    enginesLit: litCount(throttles),
    flaps: motion.flapsAt(time),
    caught: time >= 0,
  };
}

const BOOSTER_HANG = vehicleReading('booster', BOOSTER_RUN.end, CATCH.boosterBeamTop);
const SHIP_START = vehicleReading('ship', SHIP_RUN.start, CATCH.shipBeamTop);

function orbitVehicle(phase: number, clock: number): VehicleReading {
  const share = smoothstep(orbitShare(phase), 0, 1);
  const [fromX, fromY] = BOOSTER_HANG.catchCentre;
  const [toX, toY] = SHIP_START.catchCentre;
  return {
    ...SHIP_START,
    visible: false,
    catchCentre: [lerp(fromX, toX, share), lerp(fromY, toY, share), 0],
    timeToCatch: SHIP_CATCH_CLOCK_S - clock,
  };
}

function currentVehicle(phase: number, clock: number): VehicleReading {
  const arms = armsAt(phase);
  if (phase < ORBIT.start)
    return vehicleReading('booster', boosterTime(phase), arms.beamTop, arms.sled);
  if (inOrbit(phase)) return orbitVehicle(phase, clock);
  return vehicleReading('ship', shipTime(phase), arms.beamTop, arms.sled);
}

export function runAt(phase: number): RunReading {
  const clock = clockAt(phase);
  return {
    phase: phaseAt(phase),
    clock,
    inOrbit: inOrbit(phase),
    vehicle: currentVehicle(phase, clock),
    arms: armsAt(phase),
    forces: forcesAt(phase),
    load: loadAt(phase),
  };
}
