import { describe, expect, it } from 'vitest';
import {
  CHANNELS,
  COLOURS,
  FILTER_WEIGHTS,
  TABLE,
  columnOfKeV,
  emissionAt,
  emissionTable,
  kmOfRow,
  keVOfColumn,
  rowOfKm,
} from './light';
import type { Channel } from './light';

const HEIGHTS = Array.from({ length: 1600 }, (_, step) => 76 + step * 0.25);

function brightestKm(keV: number, channel: Channel): number {
  const index = CHANNELS.indexOf(channel);
  return HEIGHTS.reduce((best, km) =>
    emissionAt(keV, km)[index] > emissionAt(keV, best)[index] ? km : best,
  );
}

function sum(keV: number, channel: Channel): number {
  const index = CHANNELS.indexOf(channel);
  return HEIGHTS.reduce((total, km) => total + emissionAt(keV, km)[index], 0);
}

describe('the light of the air', () => {
  it('is green near 114 km for the electrons of an ordinary arc', () => {
    expect(Math.abs(brightestKm(5, 'green') - 114.8)).toBeLessThan(3);
    expect(Math.abs(brightestKm(5, 'violet') - 116.6)).toBeLessThan(6);
  });

  it('is red only high up, at any speed', () => {
    [0.3, 1, 5, 10, 30].forEach((keV) => {
      expect(brightestKm(keV, 'red')).toBeGreaterThan(200);
      expect(brightestKm(keV, 'red')).toBeLessThan(260);
    });
    const [greenLow, redLow] = emissionAt(5, 105);
    expect(redLow / greenLow).toBeLessThan(1e-3);
  });

  it('turns redder with slow electrons and pinker with fast ones', () => {
    const redness = [0.3, 1, 5, 10].map((keV) => sum(keV, 'red') / sum(keV, 'green'));
    const pinkness = [1, 5, 10, 30].map((keV) => sum(keV, 'pink') / sum(keV, 'green'));
    redness.slice(1).forEach((value, index) => expect(value).toBeLessThan(redness[index]));
    pinkness.slice(1).forEach((value, index) => expect(value).toBeGreaterThan(pinkness[index]));
  });

  it('puts the pink hem under the green', () => {
    const at = (km: number) => emissionAt(9, km);
    expect(at(95)[3]).toBeGreaterThan(at(95)[0]);
    expect(at(115)[3]).toBeLessThan(at(115)[0] / 5);
  });

  it('shows one colour through a filter', () => {
    expect(FILTER_WEIGHTS.all).toEqual([1, 1, 1, 1]);
    (['green', 'red', 'violet'] as const).forEach((id, index) =>
      expect(FILTER_WEIGHTS[id].indexOf(1)).toBe(index),
    );
    expect(Object.keys(COLOURS)).toEqual([...CHANNELS]);
  });
});

describe('the table for the shader', () => {
  it('finds its rows and columns again', () => {
    [0, 40, 159].forEach((row) => expect(rowOfKm(kmOfRow(row))).toBeCloseTo(row));
    [0, 20, 47].forEach((column) => expect(columnOfKeV(keVOfColumn(column))).toBeCloseTo(column));
    expect(kmOfRow(1) - kmOfRow(0)).toBeLessThan(kmOfRow(159) - kmOfRow(158));
  });

  it('holds the light in units of the brightest green of 5 keV', () => {
    const table = emissionTable();
    expect(table).toHaveLength(TABLE.rows * TABLE.columns * CHANNELS.length);
    const [row, column] = [Math.round(rowOfKm(114)), Math.round(columnOfKeV(5))];
    expect(table[(row * TABLE.columns + column) * CHANNELS.length]).toBeCloseTo(1, 1);
    expect(table.every((value) => value >= 0 && value < 8)).toBe(true);
  });
});
