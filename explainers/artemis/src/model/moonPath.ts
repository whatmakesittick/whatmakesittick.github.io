import { clamp, toDegrees } from '@core/math';
import type { OutcomeReading } from '../ids';
import { hermite, line } from './curve';
import type { Curve } from './curve';
import { HOUR, MOMENTS, PUSH_MIDDLE } from './moments';
import { EARTH_MU, MOON_MU, PUSH, orbitAt } from './orbit';
import type { Orbit } from './orbit';
import { EARTH_RADIUS_KM, MOON_RADIUS_KM } from './scale';

const MOON_FAR_KM = 404_970;
const MOON_FAR_KMS = 0.9673963;
const MOON_FAR_SECONDS = 467_688;

function moonOrbit(): Orbit {
  const mu = EARTH_MU + MOON_MU;
  const long = 1 / (2 / MOON_FAR_KM - MOON_FAR_KMS ** 2 / mu);
  const low = 2 * long - MOON_FAR_KM;
  const halfLap = Math.PI * Math.sqrt(long ** 3 / mu);
  const lowSeconds = MOON_FAR_SECONDS - halfLap;
  return { mu, low, high: MOON_FAR_KM, lowAngle: -Math.PI, lowSeconds };
}

export const MOON_ORBIT = moonOrbit();

export interface Spot {
  readonly x: number;
  readonly y: number;
}

export function moonAt(seconds: number): Spot {
  const { radius, angle } = orbitAt(MOON_ORBIT, seconds);
  return { x: radius * Math.cos(angle), y: radius * Math.sin(angle) };
}

type State = readonly number[];

const [X, Y, VX, VY, MOON_X, MOON_Y, MOON_VX, MOON_VY] = [0, 1, 2, 3, 4, 5, 6, 7];

function rateOf(state: State): number[] {
  const [x, y, vx, vy, moonX, moonY, moonVx, moonVy] = state;
  const earth3 = Math.hypot(x, y) ** 3;
  const moon3 = Math.hypot(moonX, moonY) ** 3;
  const [toMoonX, toMoonY] = [moonX - x, moonY - y];
  const gap3 = Math.hypot(toMoonX, toMoonY) ** 3;
  const both = (EARTH_MU + MOON_MU) / moon3;
  return [
    vx,
    vy,
    (-EARTH_MU * x) / earth3 + MOON_MU * (toMoonX / gap3 - moonX / moon3),
    (-EARTH_MU * y) / earth3 + MOON_MU * (toMoonY / gap3 - moonY / moon3),
    moonVx,
    moonVy,
    -both * moonX,
    -both * moonY,
  ];
}

function moved(state: State, rate: State, seconds: number): number[] {
  return state.map((value, index) => value + rate[index] * seconds);
}

function stepped(state: State, seconds: number): State {
  const first = rateOf(state);
  const second = rateOf(moved(state, first, seconds / 2));
  const third = rateOf(moved(state, second, seconds / 2));
  const fourth = rateOf(moved(state, third, seconds));
  return state.map(
    (value, index) =>
      value + (seconds / 6) * (first[index] + 2 * second[index] + 2 * third[index] + fourth[index]),
  );
}

const STEP = { share: 0.02, least: 4, most: 1200 } as const;

function moonGap(state: State): number {
  return Math.hypot(state[MOON_X] - state[X], state[MOON_Y] - state[Y]);
}

function earthGap(state: State): number {
  return Math.hypot(state[X], state[Y]);
}

function stepSeconds(state: State): number {
  const byEarth = Math.sqrt(earthGap(state) ** 3 / EARTH_MU);
  const byMoon = Math.sqrt(moonGap(state) ** 3 / MOON_MU);
  return clamp(STEP.share * Math.min(byEarth, byMoon), STEP.least, STEP.most);
}

function startState(extraKms: number): State {
  const { radius, angle, speed } = PUSH;
  const fast = speed + extraKms;
  const moon = orbitAt(MOON_ORBIT, MOMENTS.pushEnd);
  const [cos, sin] = [Math.cos(moon.angle), Math.sin(moon.angle)];
  return [
    radius * Math.cos(angle),
    radius * Math.sin(angle),
    -fast * Math.sin(angle),
    fast * Math.cos(angle),
    moon.radius * cos,
    moon.radius * sin,
    moon.outward * cos - moon.across * sin,
    moon.outward * sin + moon.across * cos,
  ];
}

export interface TrackPoint extends Spot {
  readonly moon: Spot;
  readonly speedKmh: number;
}

export interface Track {
  readonly times: readonly number[];
  readonly states: readonly State[];
  readonly closestSeconds: number;
  readonly closestKm: number;
  readonly endSeconds: number;
  readonly outcome: OutcomeReading;
}

const AIR_KM = 122;
const RETURN_AFTER = 150 * HOUR;
const PAST_LOWEST = 1.02;
const LONGEST_FLIGHT = 400 * HOUR;

type Path = Pick<Track, 'times' | 'states'>;

function stateAt({ times, states }: Path, seconds: number): State {
  let low = 0;
  let high = times.length - 1;
  while (high - low > 1) {
    const middle = (low + high) >> 1;
    if (times[middle] <= seconds) low = middle;
    else high = middle;
  }
  const [before, after] = [states[low], states[high]];
  const span = times[high] - times[low];
  const share = clamp((seconds - times[low]) / span, 0, 1);
  const glide = (place: number, pace: number) =>
    hermite(share, span, [before[place], after[place]], [before[pace], after[pace]]);
  const mix = (index: number) => before[index] * (1 - share) + after[index] * share;
  return [
    glide(X, VX),
    glide(Y, VY),
    mix(VX),
    mix(VY),
    glide(MOON_X, MOON_VX),
    glide(MOON_Y, MOON_VY),
    mix(MOON_VX),
    mix(MOON_VY),
  ];
}

const HALVINGS = 40;

function lowestTime(path: Path, gap: (state: State) => number, from: number, to: number): number {
  let [low, high] = [from, to];
  for (let round = 0; round < HALVINGS; round += 1) {
    const third = (high - low) / 3;
    const [left, right] = [low + third, high - third];
    if (gap(stateAt(path, left)) < gap(stateAt(path, right))) high = right;
    else low = left;
  }
  return (low + high) / 2;
}

function crossingTime(path: Path, radius: number, from: number, to: number): number {
  let [above, below] = [from, to];
  for (let round = 0; round < HALVINGS; round += 1) {
    const middle = (above + below) / 2;
    if (earthGap(stateAt(path, middle)) > radius) above = middle;
    else below = middle;
  }
  return (above + below) / 2;
}

function lowestIndex(gaps: readonly number[]): number {
  return gaps.reduce((best, gap, index) => (gap < gaps[best] ? index : best), 0);
}

function around(times: readonly number[], index: number): readonly [number, number] {
  return [times[Math.max(0, index - 1)], times[Math.min(times.length - 1, index + 1)]];
}

function flyUntilHome(extraKms: number): Path & { readonly dived: boolean } {
  const times = [MOMENTS.pushEnd];
  const states = [startState(extraKms)];
  const airRadius = EARTH_RADIUS_KM + AIR_KM;
  let lowest = Infinity;
  for (;;) {
    const state = states[states.length - 1];
    const now = times[times.length - 1];
    const gap = earthGap(state);
    const returning = now > RETURN_AFTER;
    if (returning && gap < airRadius) return { times, states, dived: true };
    if (returning) lowest = Math.min(lowest, gap);
    if (gap > lowest * PAST_LOWEST || now > LONGEST_FLIGHT) return { times, states, dived: false };
    const step = stepSeconds(state);
    states.push(stepped(state, step));
    times.push(now + step);
  }
}

function diveAngle(state: State): number {
  const sinking = -(state[X] * state[VX] + state[Y] * state[VY]) / earthGap(state);
  return toDegrees(Math.asin(sinking / Math.hypot(state[VX], state[VY])));
}

const HOME_ANGLE = 8;

function endOf(path: Path, dived: boolean): Pick<Track, 'endSeconds' | 'outcome'> {
  const { times, states } = path;
  if (dived) {
    const radius = EARTH_RADIUS_KM + AIR_KM;
    const [from, to] = times.slice(-2);
    const endSeconds = crossingTime(path, radius, from, to);
    const angleDeg = diveAngle(stateAt(path, endSeconds));
    const outcome: OutcomeReading =
      angleDeg < HOME_ANGLE ? { kind: 'home' } : { kind: 'steep', angleDeg };
    return { endSeconds, outcome };
  }
  const gaps = states.map((state, index) =>
    times[index] > RETURN_AFTER ? earthGap(state) : Infinity,
  );
  const endSeconds = lowestTime(path, earthGap, ...around(times, lowestIndex(gaps)));
  const missKm = earthGap(stateAt(path, endSeconds)) - EARTH_RADIUS_KM;
  return { endSeconds, outcome: { kind: 'miss', missKm } };
}

function fly(extraKms: number): Track {
  const { dived, ...path } = flyUntilHome(extraKms);
  const nearest = lowestIndex(path.states.map(moonGap));
  const closestSeconds = lowestTime(path, moonGap, ...around(path.times, nearest));
  const closestKm = moonGap(stateAt(path, closestSeconds)) - MOON_RADIUS_KM;
  return { ...path, closestSeconds, closestKm, ...endOf(path, dived) };
}

export const REAL_PASS = 6545;
export const PASS_RANGE = { min: 1545, max: 11_545, step: 500 } as const;

const PASS_EXTRA = [
  -2.63, -2.347, -2.072, -1.803, -1.538, -1.277, -1.019, -0.762, -0.507, -0.253, 0, 0.253, 0.506,
  0.758, 1.012, 1.265, 1.519, 1.773, 2.029, 2.286, 2.543,
] as const;

const METRES_PER_KM = 1000;
const KMH_PER_MPS = 3.6;

function passIndex(pass: number): number {
  const { min, max, step } = PASS_RANGE;
  return Math.round((clamp(pass, min, max) - min) / step);
}

export function passExtraKmh(pass: number): number {
  return PASS_EXTRA[passIndex(pass)] * KMH_PER_MPS;
}

const tracks = new Map<number, Track>();

export function trackOf(pass: number): Track {
  const index = passIndex(pass);
  const known = tracks.get(index);
  if (known) return known;
  const track = fly(PASS_EXTRA[index] / METRES_PER_KM);
  tracks.set(index, track);
  return track;
}

export function outcomeOf(pass: number): OutcomeReading {
  return trackOf(pass).outcome;
}

export function trackAt(track: Track, seconds: number): TrackPoint {
  const state = stateAt(track, clamp(seconds, MOMENTS.pushEnd, track.endSeconds));
  return {
    x: state[X],
    y: state[Y],
    moon: { x: state[MOON_X], y: state[MOON_Y] },
    speedKmh: Math.hypot(state[VX], state[VY]) * HOUR,
  };
}

const warps = new Map<Track, Curve>();

function warpOf(track: Track, closest: number, end: number): Curve {
  const known = warps.get(track);
  if (known) return known;
  const warp = line([
    [PUSH_MIDDLE, MOMENTS.pushEnd],
    [closest, track.closestSeconds],
    [end, track.endSeconds],
  ]);
  warps.set(track, warp);
  return warp;
}

export function flownAt(seconds: number, pass: number): TrackPoint {
  const track = trackOf(pass);
  const real = pass === REAL_PASS;
  const closest = real ? MOMENTS.closest : track.closestSeconds;
  const end = real ? MOMENTS.air : track.endSeconds;
  return trackAt(track, warpOf(track, closest, end)(seconds));
}
