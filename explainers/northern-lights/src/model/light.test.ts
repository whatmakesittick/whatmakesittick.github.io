import { describe, expect, it } from 'vitest';
import {
  CHANNELS,
  COLOURS,
  ENERGY_MIX,
  FILTER_WEIGHTS,
  TABLE,
  columnOfKeV,
  emissionAt,
  emissionTable,
  filterGain,
  kmOfRow,
  keVOfColumn,
  mixAt,
  rowOfKm,
} from './light';
import type { Channel } from './light';
import { stopKm } from './electrons';

const HEIGHTS = Array.from({ length: 1600 }, (_, step) => 76 + step * 0.25);

function brightestKm(keV: number, channel: Channel, light = emissionAt): number {
  const index = CHANNELS.indexOf(channel);
  return HEIGHTS.reduce((best, km) =>
    light(keV, km)[index] > light(keV, best)[index] ? km : best,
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

  it('has as much more green than violet as measured in quiet hours and in a substorm', () => {
    const ratio = (keV: number) => sum(keV, 'green') / sum(keV, 'violet');
    const measured = { quiet: [5, 22], substorm: [1.66, 6.5] } as const;
    const within = (value: number, [least, most]: readonly [number, number]) => {
      expect(value).toBeGreaterThanOrEqual(least);
      expect(value).toBeLessThanOrEqual(most);
    };
    [1, 2, 3, 5].forEach((keV) => within(ratio(keV), measured.quiet));
    [5, 8, 10, 20].forEach((keV) => within(ratio(keV), measured.substorm));
  });

  it('has more red than green for the slowest electrons, as in the cusp', () => {
    expect(sum(0.1, 'red')).toBeGreaterThan(sum(0.1, 'green'));
    const [greenHigh, redHigh] = emissionAt(0.3, 300);
    expect(redHigh).toBeGreaterThan(greenHigh);
  });

  it('has as much red beside the violet as measured in a substorm', () => {
    [2, 3, 5].forEach((keV) => {
      const ratio = sum(keV, 'red') / sum(keV, 'violet');
      expect(ratio).toBeGreaterThan(0.071);
      expect(ratio).toBeLessThan(1);
    });
  });

  it('looks green where an ordinary arc is brightest', () => {
    const channels = emissionAt(5, brightestKm(5, 'green'));
    const [red, green, blue] = [0, 1, 2].map((part) =>
      CHANNELS.reduce((total, id, index) => total + COLOURS[id][part] * channels[index], 0),
    );
    expect(red).toBeLessThan(green / 2);
    expect(blue).toBeLessThan(green * 0.65);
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

  it('exposes longer behind the red and the violet filter, and red still fades with speed', () => {
    const shown = (filter: 'red' | 'violet', keV: number) => {
      const channel = CHANNELS.indexOf(filter);
      const peak = mixAt(keV, brightestKm(keV, filter, mixAt))[channel] / emissionAt(5, 114)[0];
      return peak * filterGain(filter, keV);
    };
    expect(filterGain('all', 5)).toBe(1);
    expect(filterGain('green', 5)).toBe(1);
    expect(shown('red', 5)).toBeGreaterThan(0.15);
    expect(shown('violet', 5)).toBeGreaterThan(0.5);
    expect(shown('red', 0.3)).toBeLessThan(1);
    expect(shown('red', 0.3)).toBeGreaterThan(1.5 * shown('red', 5));
  });
});

describe('the mix of electrons', () => {
  it('has most electrons at the energy that was set, and slower ones beside them', () => {
    const [main, ...slower] = ENERGY_MIX;
    expect(main.energy).toBe(1);
    expect(main.share).toBeGreaterThan(0.5);
    expect(ENERGY_MIX.reduce((total, { share }) => total + share, 0)).toBeCloseTo(1);
    slower.forEach(({ energy }) => expect(energy).toBeLessThan(1));
  });

  it('is brightest where the readout says', () => {
    [1, 2, 5, 10, 25].forEach((keV) =>
      expect(Math.abs(brightestKm(keV, 'green', mixAt) - stopKm(keV))).toBeLessThan(6),
    );
  });

  it('gives more red above an ordinary arc than one energy alone', () => {
    const red = CHANNELS.indexOf('red');
    expect(mixAt(5, 240)[red]).toBeGreaterThan(1.5 * emissionAt(5, 240)[red]);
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
