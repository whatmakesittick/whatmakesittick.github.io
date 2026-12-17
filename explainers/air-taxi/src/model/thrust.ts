import type { PropellerSetId, StationId } from '../ids';
import { STATION_IDS } from '../ids';
import { hoverHubs } from './layout';

export const STOPPED_STATIONS: Readonly<Record<PropellerSetId, readonly StationId[]>> = {
  allSix: [],
  twoStopped: [2, 6],
};

export const YAW_TRIM_DEG = 1.5;
export const YAW_TRIM_STATIONS: Readonly<Partial<Record<StationId, number>>> = { 1: 1, 4: -1 };
export const YAW_TRIM_MIN_PROP_UP = 0.05;
export const MAX_RPM = 900;
export const FEATHERED_PITCH_DEG = 85;

type Row = readonly number[];

function solve3(matrix: readonly Row[], rhs: Row): number[] {
  const [[a, b, c], [d, e, f], [g, h, i]] = matrix;
  const det = a * (e * i - f * h) - b * (d * i - f * g) + c * (d * h - e * g);
  const inverse = [
    [e * i - f * h, c * h - b * i, b * f - c * e],
    [f * g - d * i, a * i - c * g, c * d - a * f],
    [d * h - e * g, b * g - a * h, a * e - b * d],
  ];
  return inverse.map((row) => row.reduce((sum, value, k) => sum + (value * rhs[k]) / det, 0));
}

function allocate(working: readonly StationId[]): number[] {
  const hubs = hoverHubs();
  const rows: Row[] = [
    working.map(() => 1),
    working.map((id) => hubs[id][0]),
    working.map((id) => hubs[id][2]),
  ];
  const gram = rows.map((r) => rows.map((s) => r.reduce((sum, value, k) => sum + value * s[k], 0)));
  const weights = solve3(gram, [1, 0, 0]);
  return working.map((_, k) => rows.reduce((sum, row, j) => sum + row[k] * weights[j], 0));
}

function sharesFor(set: PropellerSetId): readonly number[] {
  const stopped = STOPPED_STATIONS[set];
  const working = STATION_IDS.filter((id) => !stopped.includes(id));
  const shares = allocate(working);
  return STATION_IDS.map((id) => {
    const index = working.indexOf(id);
    return index < 0 ? 0 : shares[index];
  });
}

export const THRUST_SHARES: Readonly<Record<PropellerSetId, readonly number[]>> = {
  allSix: sharesFor('allSix'),
  twoStopped: sharesFor('twoStopped'),
};

export function isStopped(set: PropellerSetId, station: StationId): boolean {
  return STOPPED_STATIONS[set].includes(station);
}

export function rpmForShare(rpm: number, share: number): number {
  return Math.min(MAX_RPM, rpm * Math.sqrt(STATION_IDS.length * share));
}

export function yawTrimFor(station: StationId, set: PropellerSetId, propUp: number): number {
  if (set === 'allSix' || propUp <= YAW_TRIM_MIN_PROP_UP) return 0;
  return (YAW_TRIM_STATIONS[station] ?? 0) * YAW_TRIM_DEG;
}
