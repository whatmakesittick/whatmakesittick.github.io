import { clamp, smoothstep } from '@core/math';
import type { Steps } from '@core/scene/pacing';
import type { Plan, RadarReading, SignalId } from '../ids';
import { HEAD } from './layout';
import { dayTornado } from './tornado';
import { RADAR_BEARING_DEG, beamAt } from './radar';
import { counterclockwiseAt, towardsBearing } from './scale';
import { smoothCurve } from './tables';
import { windAround } from './vortex';
import { DAY_SHEAR_MS, windAt } from './wind';

export const SCAN_MINUTES = 2;

export const RADAR_AREA = { west: -14_000, north: -38_000, sizeM: 48_000 } as const;

export const RAIN_CODE = { step: 0.3, silent: 5 } as const;
export const WIND_CODE = { middle: 128, step: 0.5 } as const;

const MOST_CODE = 255;
const SAMPLE_M = 600;
const MOST_SAMPLES = 6;
const FINEST_CELL_M = 400;
export const MOST_COLUMNS = Math.ceil(RADAR_AREA.sizeM / FINEST_CELL_M);
const LAYERS = [1 / 6, 1 / 2, 5 / 6] as const;

interface Patch {
  readonly at: Plan;
  readonly radii: Plan;
  readonly turn: number;
  readonly dbz: number;
  readonly soft: number;
}

const PATCHES: readonly Patch[] = [
  { at: [11_800, -13_200], radii: [21_000, 13_000], turn: -0.62, dbz: 33, soft: 0.6 },
  { at: [7600, -8600], radii: [13_500, 7800], turn: -0.5, dbz: 47, soft: 0.55 },
  { at: [3900, -4900], radii: [6800, 4300], turn: -0.55, dbz: 66, soft: 0.5 },
];

const RAGGED = [
  { across: 2300, along: 3900, far: 620, at: 0.7 },
  { across: -1100, along: 1700, far: 330, at: 2.3 },
  { across: 640, along: -820, far: 150, at: 4.1 },
] as const;

const HOOK = {
  middle: [500, -1500] as Plan,
  radiusM: 2900,
  halfM: 900,
  dbz: 54,
  westDeg: 30,
  halfArc: 1.95,
  gone: 4200,
  whole: 1500,
} as const;

const NOTCH = { at: [900, -1700] as Plan, radiusM: 2000, dbz: 13 } as const;
const EYE = { radiusM: 420, drop: 26, topM: 3000 } as const;
const VAULT = { at: [1550, -1750] as Plan, radiusM: 1900, drop: 30, from: 2200, to: 4200 } as const;
const THINNING = { from: 7000, to: 13_000, drop: 22 } as const;
const FAR_DRIFT = 0.55;

const TIGHT = smoothCurve([
  [0, 0.7],
  [18, 1],
  [50, 1],
  [60, 0.6],
  [66, 0.45],
]);

const STORM_SPIN = { radiusM: 2600, windMs: 34, from: 9000, to: 4500 } as const;
const TORNADO_TOP = { from: 5000, to: 1500 } as const;
const SINKING = { at: [600, -5600] as Plan, radiusM: 5600, windMs: 9, topM: 5000 } as const;

const BEAM = towardsBearing(RADAR_BEARING_DEG);

export interface Weather {
  readonly foot: Plan;
  readonly body: number;
  readonly coreM: number;
  readonly windMs: number;
  readonly tight: number;
}

export interface RadarPicture {
  readonly cellM: number;
  readonly columns: number;
  readonly codes: Uint8Array;
}

export function weatherAt(minutes: number): Weather {
  const { foot, body, ringM, windMs } = dayTornado(minutes);
  return { foot, body, coreM: ringM / 2, windMs, tight: TIGHT(minutes) };
}

function patchDbz({ at, radii, turn, dbz, soft }: Patch, x: number, z: number): number {
  const [east, south] = [x - at[0], z - at[1]];
  const along = (east * Math.cos(turn) + south * Math.sin(turn)) / radii[0];
  const across = (south * Math.cos(turn) - east * Math.sin(turn)) / radii[1];
  return dbz * smoothstep(1.12 - Math.hypot(along, across), 0, soft);
}

function hookDbz(x: number, z: number, heightM: number, tight: number): number {
  const [east, south] = [x - HOOK.middle[0], z - HOOK.middle[1]];
  const off = Math.abs(Math.hypot(east, south) - HOOK.radiusM) / HOOK.halfM;
  const west = Math.atan2(south, -east) - (HOOK.westDeg * Math.PI) / 180;
  const along = smoothstep(HOOK.halfArc - Math.abs(west), 0, 0.5);
  const low = 1 - smoothstep(heightM, HOOK.whole, HOOK.gone);
  return HOOK.dbz * tight * low * along * smoothstep(1.25 - off, 0, 0.9);
}

function ragged(x: number, z: number): Plan {
  return RAGGED.reduce<Plan>(
    ([east, south], { across, along, far, at }) => [
      east + far * Math.sin(z / across + x / along + at),
      south + far * Math.sin(x / across - z / along + 2 * at),
    ],
    [x, z],
  );
}

function hole(awayM: number, radiusM: number): number {
  return 1 - smoothstep(awayM, radiusM * 0.55, radiusM * 1.25);
}

export function rainAt(x: number, z: number, heightM: number, weather: Weather): number {
  const { foot, body, tight } = weather;
  const drift = FAR_DRIFT * Math.max(0, heightM - 1500);
  const [east, south] = ragged(x, z);
  const steady = PATCHES.map((patch) => patchDbz(patch, east - drift, south + drift * 0.3));
  const shallow = 1 - smoothstep(heightM, HOOK.whole, HOOK.gone);
  const notch = hole(Math.hypot(x - NOTCH.at[0], z - NOTCH.at[1]), NOTCH.radiusM) * tight * shallow;
  const falling = Math.max(...steady, hookDbz(x, z, heightM, tight));
  const rain = falling - Math.max(0, falling - NOTCH.dbz) * notch;
  const eye = hole(Math.hypot(x - foot[0], z - foot[1]), EYE.radiusM) * body;
  const low = 1 - smoothstep(heightM, EYE.topM / 2, EYE.topM);
  const high = smoothstep(heightM, VAULT.from, VAULT.to);
  const vault = hole(Math.hypot(x - VAULT.at[0], z - VAULT.at[1]), VAULT.radiusM) * high;
  const thin = THINNING.drop * smoothstep(heightM, THINNING.from, THINNING.to);
  return Math.max(0, rain - eye * low * EYE.drop - vault * VAULT.drop - thin);
}

function turning(x: number, z: number, centre: Plan, radiusM: number, windMs: number): number {
  const away = Math.hypot(x - centre[0], z - centre[1]);
  const [east, south] = counterclockwiseAt([x, z], centre);
  return windAround(away, radiusM, windMs) * (east * BEAM[0] + south * BEAM[1]);
}

export function windAlongBeam(x: number, z: number, heightM: number, weather: Weather): number {
  const { foot, coreM, windMs } = weather;
  const calm = windAt(heightM, DAY_SHEAR_MS);
  const steady = (calm[0] * BEAM[0] + calm[1] * BEAM[1]) * 0.7;
  const storm = STORM_SPIN.windMs * (1 - smoothstep(heightM, STORM_SPIN.to, STORM_SPIN.from));
  const tornado = windMs * (1 - smoothstep(heightM, TORNADO_TOP.to, TORNADO_TOP.from));
  const sunk = hole(Math.hypot(x - SINKING.at[0], z - SINKING.at[1]), SINKING.radiusM);
  const low = 1 - smoothstep(heightM, SINKING.topM / 2, SINKING.topM);
  return (
    steady +
    turning(x, z, HEAD, STORM_SPIN.radiusM, storm) +
    turning(x, z, foot, coreM, tornado) -
    sunk * low * SINKING.windMs
  );
}

function codeOf(signal: SignalId, rain: number, wind: number): number {
  if (rain < RAIN_CODE.silent) return 0;
  const code = signal === 'rain' ? rain / RAIN_CODE.step : WIND_CODE.middle + wind / WIND_CODE.step;
  return clamp(Math.round(code), 1, MOST_CODE);
}

export function* paintRows({
  signal,
  distanceKm,
  minute,
}: Pick<RadarReading, 'signal' | 'distanceKm' | 'minute'>): Steps<RadarPicture> {
  const { bottomM, topM, widthM } = beamAt(distanceKm);
  const cellM = Math.max(FINEST_CELL_M, widthM);
  const columns = Math.ceil(RADAR_AREA.sizeM / cellM);
  const samples = clamp(Math.round(cellM / SAMPLE_M), 1, MOST_SAMPLES);
  const heights = LAYERS.map((share) => bottomM + (topM - bottomM) * share);
  const count = samples ** 2 * heights.length;
  const weather = weatherAt(minute);
  const codes = new Uint8Array(columns ** 2);
  for (let cell = 0; cell < codes.length; cell += 1) {
    const west = RADAR_AREA.west + (cell % columns) * cellM;
    const north = RADAR_AREA.north + Math.floor(cell / columns) * cellM;
    let [rain, wind] = [0, 0];
    for (let sample = 0; sample < samples ** 2; sample += 1) {
      const x = west + (((sample % samples) + 0.5) / samples) * cellM;
      const z = north + ((Math.floor(sample / samples) + 0.5) / samples) * cellM;
      for (const heightM of heights) {
        rain += rainAt(x, z, heightM, weather);
        if (signal === 'wind') wind += windAlongBeam(x, z, heightM, weather);
      }
    }
    codes[cell] = codeOf(signal, rain / count, wind / count);
    if (cell % columns === columns - 1) yield;
  }
  return { cellM, columns, codes };
}

export function radarKey({ signal, distanceKm, minute }: RadarReading): string {
  return [signal, distanceKm, minute].join(' ');
}
