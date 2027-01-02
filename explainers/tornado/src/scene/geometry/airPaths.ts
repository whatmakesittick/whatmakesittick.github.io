import { clamp, smoothstep } from '@core/math';
import { seededRandom } from '@core/random';
import { runNow } from '@core/scene/pacing';
import type { Steps } from '@core/scene/pacing';
import { TOWER, WIND_ALOFT } from '../../model/layout';
import { HEAD } from '../parts/skyState';
import type { StormState } from '../parts/skyState';
import { supercellShare } from '../parts/skyState';
import { leanOf } from '../parts/stormShape';
import { MIX, onArc } from './airFamily';
import type { Family, FamilyId, Spot, Streams } from './airFamily';
import { RING_FAMILIES } from './ringPaths';

const { hypot, min } = Math;

export type Scheme = 'storm' | 'ring';

export interface AirPaths {
  readonly rows: number;
  readonly points: number;
  readonly places: Float32Array;
  readonly kinds: readonly Streams[];
  readonly families: readonly FamilyId[];
}

const POINTS = 128;
const SMOOTHINGS = 5;
const TRIES_PER_POINT = 6;
const PER_POINT = 4;
const LOWEST_M = 70;
const SEED = 23;

const ROOM = { perM: 0.11, leastM: 45, mostM: 620, upPerM: 0.05, rainM: 520 } as const;

const INFLOW = { ms: 15, fromM: 5200, swirl: 0.5 } as const;
const UPDRAFT = { ms: 36, wideM: 1700, edgeM: 5000, turnMs: 58 } as const;
const ALOFT = { ms: 42, spreadMs: 36 } as const;

function updraftAt(storm: StormState, y: number): readonly [number, number] {
  const drift = leanOf(storm) * (y - storm.baseM);
  return [TOWER.at[0] + WIND_ALOFT[0] * drift, TOWER.at[1] + WIND_ALOFT[1] * drift];
}

function warmWind(storm: StormState, [x, y, z]: Spot): Spot {
  const [axisX, axisZ] = updraftAt(storm, Math.max(y, storm.baseM));
  const [east, south] = [x - axisX, z - axisZ];
  const r = hypot(east, south) + 1;
  const inside = 1 - smoothstep(r, UPDRAFT.wideM, UPDRAFT.edgeM);
  const high = smoothstep(y, storm.topM * 0.74, storm.topM * 0.93);
  const low = 1 - smoothstep(y, storm.baseM * 0.7, storm.baseM * 2.6);
  const turning = supercellShare(storm);
  const lift = inside * UPDRAFT.ms * smoothstep(y, 0, storm.baseM * 1.6) * (1 - high) + inside * 3;
  const pull = -INFLOW.ms * low * min(r / 1800, 1) * (1 - 0.5 * smoothstep(r, 9000, 20_000));
  const hold = -9 * (1 - low) * (1 - high) * clamp((r - UPDRAFT.wideM) / 900, 0, 1);
  const spin =
    turning *
    (1 - high) *
    (UPDRAFT.turnMs * inside + INFLOW.ms * INFLOW.swirl * low * (1 - inside));
  const out = high * ALOFT.spreadMs * (1.6 - 0.6 * turning);
  const radial = pull + hold + out;
  const along = high * ALOFT.ms * turning;
  return [
    (east / r) * radial + (south / r) * spin + WIND_ALOFT[0] * along,
    lift,
    (south / r) * radial - (east / r) * spin + WIND_ALOFT[1] * along,
  ];
}

const PULL_IN = { ms: 24, coreM: 260 } as const;

function aroundHead([x, , z]: Spot, inwardMs: number, spinMs: number): readonly [number, number] {
  const [east, south] = [x - HEAD[0], z - HEAD[1]];
  const r = hypot(east, south) + 1;
  const inward = -inwardMs * smoothstep(r, PULL_IN.coreM * 0.5, PULL_IN.coreM * 2);
  const spin = (spinMs * PULL_IN.coreM * 3) / (r + PULL_IN.coreM * 2);
  return [(east / r) * inward + (south / r) * spin, (south / r) * inward - (east / r) * spin];
}

function tornadoWind(storm: StormState, spot: Spot): Spot {
  const [x, y, z] = spot;
  const r = hypot(x - HEAD[0], z - HEAD[1]);
  const inside = 1 - smoothstep(r, PULL_IN.coreM, PULL_IN.coreM * 3);
  if (y > storm.baseM) return warmWind(storm, spot);
  const [east, south] = aroundHead(spot, PULL_IN.ms * 0.55, 34);
  return [east, 3 + 26 * inside, south];
}

function rearWind(_storm: StormState, spot: Spot): Spot {
  const [x, y, z] = spot;
  const r = hypot(x - HEAD[0], z - HEAD[1]);
  const close = 1 - smoothstep(r, 1500, 4200);
  const [east, south] = aroundHead(spot, 3, 26);
  const sink = y > 260 ? -(9 + 9 * smoothstep(y, 300, 2500)) : 0;
  const rise = close * (1 - smoothstep(r, 300, 900)) * 14;
  return [
    17 * (1 - close) + east * close,
    sink * (1 - 0.3 * close) + rise,
    3 * (1 - close) + south * close,
  ];
}

const RAIN = { x: 7600, z: -6200, drift: [-15, 8] } as const;

function rainWind(_storm: StormState, [x, y, z]: Spot): Spot {
  const [east, south] = [x - RAIN.x, z - RAIN.z];
  const r = hypot(east, south) + 1;
  const low = 1 - smoothstep(y, 250, 1700);
  const spread = 7 * low;
  return [
    (east / r) * spread + RAIN.drift[0] * low + 6 * (1 - low) * WIND_ALOFT[0],
    y > 190 ? -(5 + 8 * smoothstep(y, 200, 1500)) : 0,
    (south / r) * spread + RAIN.drift[1] * low + 6 * (1 - low) * WIND_ALOFT[1],
  ];
}

function roomAtHead([x, , z]: Spot): number {
  return clamp(hypot(x - HEAD[0], z - HEAD[1]) * ROOM.perM, ROOM.leastM, ROOM.mostM);
}

const STORM_FAMILIES: readonly Family[] = [
  {
    id: 'inflow',
    kind: 'warm',
    count: MIX.inflow,
    secondsPerPoint: 15,
    wind: warmWind,
    roomM: ([, y]) => ROOM.mostM + y * ROOM.upPerM,
    start: (random, share) =>
      onArc(96, 178, 13_500 + 5500 * random(), 120 + 950 * random() ** 1.5, share),
  },
  {
    id: 'tornado',
    kind: 'warm',
    count: MIX.tornado,
    secondsPerPoint: 15,
    wind: tornadoWind,
    roomM: roomAtHead,
    start: (random, share) => onArc(70, 190, 3600 + 2200 * random(), 80 + 120 * random(), share),
  },
  {
    id: 'rear',
    kind: 'cool',
    count: MIX.rear,
    secondsPerPoint: 7,
    wind: rearWind,
    roomM: roomAtHead,
    start: (random, share) =>
      onArc(238, 292, 8200 + 2600 * random(), 2300 + 2700 * random(), share),
  },
  {
    id: 'rain',
    kind: 'cool',
    count: MIX.rain,
    secondsPerPoint: 7,
    wind: rainWind,
    roomM: () => ROOM.rainM,
    start: (random) => [
      RAIN.x + (random() - 0.5) * 14_000,
      1500 + 3000 * random(),
      RAIN.z + (random() - 0.5) * 7600,
    ],
  },
];

const FAMILIES: Readonly<Record<Scheme, readonly Family[]>> = {
  storm: STORM_FAMILIES,
  ring: RING_FAMILIES,
};

function smoothed(places: readonly number[]): readonly number[] {
  const last = places.length - PER_POINT;
  return places.map((place, at) =>
    at < PER_POINT || at >= last
      ? place
      : (places[at - PER_POINT] + 2 * place + places[at + PER_POINT]) / 4,
  );
}

function trace(
  storm: StormState,
  { secondsPerPoint, wind, roomM }: Family,
  start: Spot,
): readonly number[] {
  let spot = start;
  const step = secondsPerPoint / TRIES_PER_POINT;
  const traced: number[] = [];
  for (let point = 0; point < POINTS; point += 1) {
    traced.push(...spot, roomM(spot));
    for (let part = 0; part < TRIES_PER_POINT; part += 1) {
      const speed = wind(storm, spot);
      const [x, y, z] = spot;
      spot = [
        x + speed[0] * step,
        clamp(y + speed[1] * step, LOWEST_M, storm.topM - 250),
        z + speed[2] * step,
      ];
    }
  }
  let places: readonly number[] = traced;
  for (let pass = 0; pass < SMOOTHINGS; pass += 1) places = smoothed(places);
  return places;
}

export function* airPathSteps(storm: StormState, scheme: Scheme): Steps<AirPaths> {
  const random = seededRandom(SEED);
  const families = FAMILIES[scheme];
  const places: number[][] = [];
  for (const family of families)
    for (let index = 0; index < family.count; index += 1) {
      const share = (index + random()) / family.count;
      places.push([...trace(storm, family, family.start(random, share))]);
      yield;
    }
  const rowsOf = <Value>(valueOf: (family: Family) => Value) =>
    families.flatMap((family) => Array.from({ length: family.count }, () => valueOf(family)));
  return {
    rows: places.length,
    points: POINTS,
    places: new Float32Array(places.flat()),
    kinds: rowsOf(({ kind }) => kind),
    families: rowsOf(({ id }) => id),
  };
}

export function airPaths(storm: StormState, scheme: Scheme = 'storm'): AirPaths {
  return runNow(airPathSteps(storm, scheme));
}
