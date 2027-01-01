import { lerp } from '@core/math';
import type { FilterId } from '../ids';
import { airAt } from './air';
import type { Air } from './air';
import { ionisationOf } from './electrons';

export const CHANNELS = ['green', 'red', 'violet', 'pink'] as const;

export type Channel = (typeof CHANNELS)[number];

export type ChannelValues = readonly [green: number, red: number, violet: number, pink: number];

function greenShare({ oxygen, oxygenPairs, all, kelvin }: Air): number {
  const lost = 4e-12 * Math.exp(-865 / kelvin) * oxygenPairs;
  return ((2.6 * oxygen) / all + 0.12) * (1.335 / (1.335 + lost));
}

function redShare({ oxygen, oxygenPairs, nitrogen, all, kelvin }: Air): number {
  const lost =
    2e-11 * Math.exp(111 / kelvin) * nitrogen +
    2.9e-11 * Math.exp(67 / kelvin) * oxygenPairs +
    8e-12 * oxygen;
  return ((5.4 * oxygen) / all + 0.32) * (0.0091 / (0.0091 + lost));
}

function violetShare({ nitrogen, all }: Air): number {
  return (0.15 * nitrogen) / all;
}

const HEM_PER_CM3 = 2.2e13;

function pinkShare({ nitrogen, all }: Air): number {
  return (0.9 * nitrogen) / all / (1 + HEM_PER_CM3 / all);
}

export function sharesAt(km: number): ChannelValues {
  const air = airAt(km);
  return [greenShare(air), redShare(air), violetShare(air), pinkShare(air)];
}

export function emissionAt(keV: number, km: number): ChannelValues {
  const pairs = ionisationOf(keV)(km);
  const [green, red, violet, pink] = sharesAt(km);
  return [green * pairs, red * pairs, violet * pairs, pink * pairs];
}

export const ENERGY_MIX = [
  { share: 0.7, energy: 1 },
  { share: 0.18, energy: 0.4 },
  { share: 0.12, energy: 0.06 },
] as const;

export function mixAt(keV: number, km: number): ChannelValues {
  const parts = ENERGY_MIX.map(({ share, energy }) => {
    const pairs = ionisationOf(Math.max(keV * energy, TABLE.leastKeV))(km);
    return share * pairs;
  });
  const pairs = parts.reduce((sum, part) => sum + part, 0);
  const [green, red, violet, pink] = sharesAt(km);
  return [green * pairs, red * pairs, violet * pairs, pink * pairs];
}

export const COLOURS: Readonly<Record<Channel, readonly [number, number, number]>> = {
  green: [0.12, 1, 0.3],
  red: [1, 0.07, 0.06],
  violet: [0.34, 0.16, 1],
  pink: [1, 0.24, 0.52],
};

export const FILTER_WEIGHTS: Readonly<Record<FilterId, ChannelValues>> = {
  all: [1, 1, 1, 1],
  green: [1, 0, 0, 0],
  red: [0, 1, 0, 0],
  violet: [0, 0, 1, 0],
};

const FULL_GREEN = { keV: 5, km: 114 } as const;
const FILTER_POWER = 0.7;
const SAMPLE_KM = 5;

function brightest(channel: number, keV: number): number {
  let most = 0;
  for (let km = TABLE.lowestKm; km <= TABLE.highestKm; km += SAMPLE_KM) {
    most = Math.max(most, mixAt(keV, km)[channel]);
  }
  return most / emissionAt(FULL_GREEN.keV, FULL_GREEN.km)[0];
}

export function filterGain(filter: FilterId, keV: number): number {
  if (filter === 'all' || filter === 'green') return 1;
  return brightest(CHANNELS.indexOf(filter), keV) ** -FILTER_POWER;
}

export const TABLE = {
  rows: 160,
  columns: 48,
  lowestKm: 75,
  highestKm: 500,
  leastKeV: 0.1,
  mostKeV: 60,
} as const;

const HEIGHT_POWER = 2;

export function kmOfRow(row: number): number {
  return lerp(TABLE.lowestKm, TABLE.highestKm, (row / (TABLE.rows - 1)) ** HEIGHT_POWER);
}

export function rowOfKm(km: number): number {
  const share = (km - TABLE.lowestKm) / (TABLE.highestKm - TABLE.lowestKm);
  return (TABLE.rows - 1) * Math.max(share, 0) ** (1 / HEIGHT_POWER);
}

export function keVOfColumn(column: number): number {
  return TABLE.leastKeV * (TABLE.mostKeV / TABLE.leastKeV) ** (column / (TABLE.columns - 1));
}

export function columnOfKeV(keV: number): number {
  const share = Math.log(keV / TABLE.leastKeV) / Math.log(TABLE.mostKeV / TABLE.leastKeV);
  return (TABLE.columns - 1) * share;
}

export function emissionTable(): Float32Array {
  const { rows, columns } = TABLE;
  const values = new Float32Array(rows * columns * CHANNELS.length);
  const [full] = emissionAt(FULL_GREEN.keV, FULL_GREEN.km);
  const shares = Array.from({ length: rows }, (_, row) => sharesAt(kmOfRow(row)));
  for (let column = 0; column < columns; column += 1) {
    const ionisation = ionisationOf(keVOfColumn(column));
    shares.forEach((channels, row) => {
      const pairs = ionisation(kmOfRow(row)) / full;
      const start = (row * columns + column) * CHANNELS.length;
      channels.forEach((share, channel) => {
        values[start + channel] = share * pairs;
      });
    });
  }
  return values;
}
