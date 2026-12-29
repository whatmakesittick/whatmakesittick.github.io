import { FULL_TURN, clamp, lerp, smoothstep, toRadians } from '@core/math';
import { climbAt } from './climb';
import { HOUR, MOMENTS, PUSH_MIDDLE } from './moments';
import { EARTH_RADIUS_KM } from './scale';

export const EARTH_MU = 398_600.44;
export const MOON_MU = 4902.8;

export interface Orbit {
  readonly mu: number;
  readonly low: number;
  readonly high: number;
  readonly lowAngle: number;
  readonly lowSeconds: number;
}

export interface OrbitReading {
  readonly radius: number;
  readonly angle: number;
  readonly speed: number;
  readonly outward: number;
  readonly across: number;
}

const MOST_ROUNDS = 12;
const CLOSE_ENOUGH = 1e-12;

function halfLong({ low, high }: Pick<Orbit, 'low' | 'high'>): number {
  return (low + high) / 2;
}

function roundness({ low, high }: Pick<Orbit, 'low' | 'high'>): number {
  return (high - low) / (high + low);
}

export function lapSeconds(orbit: Pick<Orbit, 'mu' | 'low' | 'high'>): number {
  return FULL_TURN * Math.sqrt(halfLong(orbit) ** 3 / orbit.mu);
}

function solveKepler(mean: number, eccentricity: number): number {
  let guess = eccentricity > 0.8 ? Math.PI * Math.sign(mean || 1) : mean;
  for (let round = 0; round < MOST_ROUNDS; round += 1) {
    const change =
      (guess - eccentricity * Math.sin(guess) - mean) / (1 - eccentricity * Math.cos(guess));
    guess -= change;
    if (Math.abs(change) < CLOSE_ENOUGH) break;
  }
  return guess;
}

export function orbitAt(orbit: Orbit, seconds: number): OrbitReading {
  const long = halfLong(orbit);
  const e = roundness(orbit);
  const passed = (FULL_TURN * (seconds - orbit.lowSeconds)) / lapSeconds(orbit);
  const laps = Math.round(passed / FULL_TURN);
  const inner = solveKepler(passed - laps * FULL_TURN, e);
  const turn =
    2 * Math.atan2(Math.sqrt(1 + e) * Math.sin(inner / 2), Math.sqrt(1 - e) * Math.cos(inner / 2));
  const radius = long * (1 - e * Math.cos(inner));
  const pace = Math.sqrt(orbit.mu / (long * (1 - e * e)));
  return {
    radius,
    angle: orbit.lowAngle + turn + laps * FULL_TURN,
    speed: Math.sqrt(orbit.mu * (2 / radius - 1 / long)),
    outward: pace * e * Math.sin(turn),
    across: pace * (1 + e * Math.cos(turn)),
  };
}

const LAUNCH_ANGLE = toRadians(192.6);
const SPIN = { angle: toRadians(1.8), seconds: MOMENTS.cutoff } as const;

export function climbAngle(downrangeKm: number, seconds: number): number {
  const spun = (SPIN.angle * seconds) / SPIN.seconds;
  return LAUNCH_ANGLE + downrangeKm / EARTH_RADIUS_KM + spun;
}

export const PUSH = { radius: EARTH_RADIUS_KM + 190, angle: 3.176483, speed: 10.9378 } as const;
const PARKING = { low: EARTH_RADIUS_KM + 27, high: EARTH_RADIUS_KM + 2223 } as const;
const RAISED_LOW = EARTH_RADIUS_KM + 185;
const HIGH_TOP = EARTH_RADIUS_KM + 70_144;

function parkingOrbit(): Orbit {
  const { heightKm, downrangeKm } = climbAt(MOMENTS.core);
  const radius = EARTH_RADIUS_KM + heightKm;
  const e = roundness(PARKING);
  const turn = Math.acos(((halfLong(PARKING) * (1 - e * e)) / radius - 1) / e);
  const inner = 2 * Math.atan(Math.sqrt((1 - e) / (1 + e)) * Math.tan(turn / 2));
  const lap = lapSeconds({ mu: EARTH_MU, ...PARKING });
  return {
    mu: EARTH_MU,
    ...PARKING,
    lowAngle: climbAngle(downrangeKm, MOMENTS.core) - turn,
    lowSeconds: MOMENTS.core - (lap * (inner - e * Math.sin(inner))) / FULL_TURN,
  };
}

export const FIRST_ORBIT = parkingOrbit();
export const FIRST_TOP_SECONDS = FIRST_ORBIT.lowSeconds + lapSeconds(FIRST_ORBIT) / 2;

function raisedOrbit(): Orbit {
  const shape = { mu: EARTH_MU, low: RAISED_LOW, high: PARKING.high };
  return {
    ...shape,
    lowAngle: FIRST_ORBIT.lowAngle,
    lowSeconds: FIRST_TOP_SECONDS - lapSeconds(shape) / 2,
  };
}

export const RAISED_ORBIT = raisedOrbit();

export const HIGH_ORBIT: Orbit = {
  mu: EARTH_MU,
  low: PUSH.radius,
  high: HIGH_TOP,
  lowAngle: PUSH.angle,
  lowSeconds: PUSH_MIDDLE,
};

const HIGH_FROM = 6000;

export interface FirstDayReading {
  readonly radiusKm: number;
  readonly angle: number;
  readonly speedKmh: number;
}

function nearest(angle: number, reference: number): number {
  return angle + FULL_TURN * Math.round((reference - angle) / FULL_TURN);
}

const PUSH_GAIN = PUSH.speed - orbitAt(HIGH_ORBIT, PUSH_MIDDLE).speed;

export function pushedShare(seconds: number): number {
  const { push, pushEnd } = MOMENTS;
  return clamp((seconds - push) / (pushEnd - push), 0, 1);
}

export function pushMissingKmh(seconds: number): number {
  return PUSH_GAIN * (1 - pushedShare(seconds)) * HOUR;
}

const SPIN_KMS = orbitAt(FIRST_ORBIT, MOMENTS.core).speed - climbAt(MOMENTS.core).speedKmh / HOUR;

export function firstDayAt(seconds: number): FirstDayReading {
  const { core, raise, swing, swingEnd } = MOMENTS;
  const low = orbitAt(seconds < FIRST_TOP_SECONDS ? FIRST_ORBIT : RAISED_ORBIT, seconds);
  const high = orbitAt(HIGH_ORBIT, Math.max(seconds, HIGH_FROM));
  const share = smoothstep(seconds, swing, swingEnd);
  const overGround = 1 - clamp((seconds - core) / (raise - core), 0, 1);
  const angle = share < 1 ? lerp(low.angle, nearest(high.angle, low.angle), share) : high.angle;
  const speed = lerp(low.speed, high.speed, share) + PUSH_GAIN * pushedShare(seconds);
  return {
    radiusKm: lerp(low.radius, high.radius, share),
    angle,
    speedKmh: (speed - SPIN_KMS * overGround) * HOUR,
  };
}
