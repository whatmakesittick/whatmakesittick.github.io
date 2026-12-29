import { clamp, lerp, smoothstep, toRadians } from '@core/math';
import type { Direction, PlaceReading, PoseReading, Run } from '../ids';
import { climbAt, leanAt } from './climb';
import { secondsAt } from './clock';
import { entryAt } from './entry';
import { DAY, MOMENTS, PUSH_MIDDLE } from './moments';
import { REAL_PASS, flownAt, moonAt } from './moonPath';
import { climbAngle, firstDayAt, pushMissingKmh } from './orbit';
import { EARTH_RADIUS_KM, METRES_PER_KM, PAD_FOCUS } from './scale';
import { normalised, slerp } from './vectors';

const LAST_MOON_SECONDS = 10 * DAY;

interface Polar {
  readonly radiusKm: number;
  readonly angle: number;
  readonly speedKmh: number;
  readonly downrangeKm: number;
}

function fromPolar(seconds: number, { radiusKm, angle, ...rest }: Polar): PlaceReading {
  const moon = moonAt(clamp(seconds, 0, LAST_MOON_SECONDS));
  return {
    x: radiusKm * Math.cos(angle),
    y: radiusKm * Math.sin(angle),
    moonX: moon.x,
    moonY: moon.y,
    radiusKm,
    heightKm: radiusKm - EARTH_RADIUS_KM,
    ...rest,
  };
}

function climbPlace(seconds: number, kept: boolean): PlaceReading {
  const flown = Math.max(0, seconds);
  const { heightKm, speedKmh, downrangeKm } = climbAt(flown, kept);
  const angle = climbAngle(downrangeKm, flown);
  return fromPolar(seconds, { radiusKm: EARTH_RADIUS_KM + heightKm, angle, speedKmh, downrangeKm });
}

function trackPlace(seconds: number, pass: number): PlaceReading {
  const { x, y, moon, speedKmh } = flownAt(seconds, pass);
  const radiusKm = Math.hypot(x, y);
  return {
    x,
    y,
    moonX: moon.x,
    moonY: moon.y,
    radiusKm,
    heightKm: radiusKm - EARTH_RADIUS_KM,
    downrangeKm: 0,
    speedKmh: speedKmh - pushMissingKmh(seconds),
  };
}

function slowedToGround(seconds: number, place: PlaceReading): PlaceReading {
  const share = clamp((seconds - MOMENTS.module) / (MOMENTS.air - MOMENTS.module), 0, 1);
  const overGround = flownAt(MOMENTS.air, REAL_PASS).speedKmh - entryAt(0).speedKmh;
  return { ...place, speedKmh: place.speedKmh - overGround * share ** 3 };
}

function entryPlace(seconds: number): PlaceReading {
  const { heightKm, speedKmh, distanceKm } = entryAt(seconds - MOMENTS.air);
  const edge = flownAt(MOMENTS.air, REAL_PASS);
  const angle = Math.atan2(edge.y, edge.x) + distanceKm / EARTH_RADIUS_KM;
  return {
    ...fromPolar(seconds, {
      radiusKm: EARTH_RADIUS_KM + heightKm,
      angle,
      speedKmh,
      downrangeKm: distanceKm,
    }),
    moonX: edge.moon.x,
    moonY: edge.moon.y,
  };
}

export function placeAt(seconds: number, { kind, pass }: Run): PlaceReading {
  if (kind === 'kept') return climbPlace(seconds, true);
  if (seconds <= MOMENTS.core) return climbPlace(seconds, false);
  if (seconds < PUSH_MIDDLE) return fromPolar(seconds, { ...firstDayAt(seconds), downrangeKm: 0 });
  if (kind === 'aimed') return trackPlace(seconds, pass);
  if (seconds < MOMENTS.air) return slowedToGround(seconds, trackPlace(seconds, REAL_PASS));
  return entryPlace(seconds);
}

const LEVEL = noseOf(88);
const CRUISE = normalised([0.55, 0.45, -0.7]);
const FORWARD: Direction = [1, 0, 0];
const BY_THE_MOON = normalised([-0.42, 0.55, -0.72]);
const SHIELD_FIRST = normalised([-0.92, 0.39, 0]);
const UPRIGHT: Direction = [0, 1, 0];

type NoseKey = readonly [unit: number, nose: Direction];

const OUTBOUND_NOSE: readonly NoseKey[] = [
  [45, LEVEL],
  [57.4, LEVEL],
  [58.4, CRUISE],
  [59.2, CRUISE],
  [60.6, FORWARD],
  [63.4, FORWARD],
  [64.5, CRUISE],
  [65.5, CRUISE],
  [66.5, BY_THE_MOON],
  [76.5, BY_THE_MOON],
  [78.5, CRUISE],
];

const HOME_NOSE: readonly NoseKey[] = [
  ...OUTBOUND_NOSE,
  [83, CRUISE],
  [85.5, SHIELD_FIRST],
  [93, SHIELD_FIRST],
  [93.6, UPRIGHT],
];

function noseOf(leanDeg: number): Direction {
  const lean = toRadians(leanDeg);
  return [Math.sin(lean), Math.cos(lean), 0];
}

function noseBetween(keys: readonly NoseKey[], unit: number): Direction {
  const next = keys.findIndex(([at]) => unit < at);
  if (next === -1) return keys[keys.length - 1][1];
  const [[from, before], [to, after]] = [keys[Math.max(0, next - 1)], keys[next]];
  return slerp(before, after, smoothstep(unit, from, to));
}

function noseAt(unit: number, run: Run): Direction {
  const seconds = secondsAt(unit, run);
  if (run.kind === 'kept' || seconds <= MOMENTS.core) {
    return noseOf(leanAt(seconds, run.kind === 'kept'));
  }
  return noseBetween(run.kind === 'aimed' ? OUTBOUND_NOSE : HOME_NOSE, unit);
}

interface FocusShift {
  readonly from: number;
  readonly to: number;
  readonly focus: number;
}

export const ORION_FOCUS = 82.6;
export const CABIN_FOCUS = 84.9;

const OUTBOUND_FOCUS: readonly FocusShift[] = [
  { from: 45, to: 47.2, focus: 80 },
  { from: 56.2, to: 57.4, focus: ORION_FOCUS },
];
const HOME_FOCUS: readonly FocusShift[] = [
  ...OUTBOUND_FOCUS,
  { from: 82.2, to: 83.5, focus: CABIN_FOCUS },
];

function focusAt(unit: number, { kind }: Run): number {
  if (kind === 'kept') return PAD_FOCUS;
  const shifts = kind === 'aimed' ? OUTBOUND_FOCUS : HOME_FOCUS;
  return shifts.reduce(
    (focus, shift) => lerp(focus, shift.focus, smoothstep(unit, shift.from, shift.to)),
    PAD_FOCUS,
  );
}

const LIFT = { share: 0.2, most: 16, from: 14.5, to: 17 } as const;

export function liftOffset(unit: number, run: Run): number {
  if (unit >= LIFT.to) return 0;
  const { heightKm } = climbAt(Math.max(0, secondsAt(unit, run)));
  const lag = Math.min(LIFT.most, LIFT.share * heightKm * METRES_PER_KM);
  return lag * (1 - smoothstep(unit, LIFT.from, LIFT.to));
}

export function poseAt(unit: number, run: Run): PoseReading {
  return { nose: noseAt(unit, run), focus: focusAt(unit, run), lift: liftOffset(unit, run) };
}
