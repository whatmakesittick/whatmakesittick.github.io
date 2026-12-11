import { beforeAll, describe, expect, it } from 'vitest';
import { MACHINE_IDS } from '../ids';
import type { MachineId } from '../ids';
import { createCoffeeStore } from '../state';
import type { CoffeeStoreState } from '../state';
import { COFFEE_READOUTS } from './readouts';
import { initTestLocale } from './testing';

const EARLY = 40;
const LATE = 600;
const ROW_INDEX = { pressure: 0, waterTemp: 1, coffee: 2, brewClock: 3, now: 4 } as const;
const GAUGE_ROWS = [ROW_INDEX.pressure, ROW_INDEX.waterTemp] as const;

function state(machine: MachineId, phase: number): CoffeeStoreState {
  return { ...createCoffeeStore().getState(), machine, phase };
}

function values(machine: MachineId, phase: number): string[] {
  return COFFEE_READOUTS.map((row) => row.value(state(machine, phase)));
}

describe('gauge rows', () => {
  beforeAll(() => initTestLocale());

  it('lists the five rows in order', () => {
    expect(COFFEE_READOUTS.map((row) => row.id)).toEqual([
      'pressure',
      'waterTemp',
      'coffee',
      'brewClock',
      'now',
    ]);
  });

  it.each(MACHINE_IDS)('changes coffee, clock and note between early and late on %s', (machine) => {
    const early = values(machine, EARLY);
    const late = values(machine, LATE);
    [ROW_INDEX.coffee, ROW_INDEX.brewClock, ROW_INDEX.now].forEach((index) =>
      expect(late[index]).not.toBe(early[index]),
    );
  });

  it.each(MACHINE_IDS)('changes at least one gauge row on %s', (machine) => {
    const early = values(machine, EARLY);
    const late = values(machine, LATE);
    expect(GAUGE_ROWS.some((index) => late[index] !== early[index])).toBe(true);
  });

  it('reads no pressure on the drip machine throughout', () => {
    for (const phase of [0, EARLY, 300, LATE, 900]) {
      expect(values('drip', phase)[ROW_INDEX.pressure]).toBe('0.0 bar');
    }
  });

  it('keeps every meter between empty and full', () => {
    for (const machine of MACHINE_IDS) {
      for (let phase = 0; phase <= 1000; phase += 50) {
        COFFEE_READOUTS.forEach((row) => {
          const share = row.meter?.share(state(machine, phase));
          if (share === undefined) return;
          expect(share).toBeGreaterThanOrEqual(0);
          expect(share).toBeLessThanOrEqual(1);
        });
      }
    }
  });

  it('is a pure function of the scrubber', () => {
    for (const machine of MACHINE_IDS) {
      expect(values(machine, LATE)).toEqual(values(machine, LATE));
    }
  });
});
