import { describe, expect, it } from 'vitest';
import { MACHINE_IDS, PHASE_IDS } from '../ids';
import { CYCLE_UNITS } from './playback';
import {
  BREW_SECONDS,
  DRIP_BED_SOAKED_S,
  DRIP_EMPTY_S,
  DRIP_FIRST_DROP_S,
  MACHINE_PHASE_SECONDS,
  PHASE_RANGES,
  machineSeconds,
  phaseAt,
  unitsAtSeconds,
} from './timeMap';

const PHASE_EDGES = {
  moka: [0, 160, 200, 295, 320],
  drip: [0, 30, 90, 422, 470],
  espresso: [0, 3, 8, 30, 34],
} as const;

const UNIT_EDGES = [0, 220, 420, 860, CYCLE_UNITS] as const;

describe('time map', () => {
  it('splits the loop into four touching phases', () => {
    PHASE_IDS.forEach((id, index) => {
      expect(PHASE_RANGES[id].start).toBe(UNIT_EDGES[index]);
      expect(PHASE_RANGES[id].end).toBe(UNIT_EDGES[index + 1]);
    });
  });

  it('names the phase at a position', () => {
    expect(phaseAt(0)).toBe('build');
    expect(phaseAt(300)).toBe('rise');
    expect(phaseAt(600)).toBe('brew');
    expect(phaseAt(999)).toBe('end');
    expect(phaseAt(CYCLE_UNITS + 300)).toBe('rise');
  });

  it("puts each machine's sourced times on the phase edges", () => {
    MACHINE_IDS.forEach((machine) => {
      PHASE_IDS.forEach((id, index) => {
        expect(MACHINE_PHASE_SECONDS[machine][id].start).toBe(PHASE_EDGES[machine][index]);
        expect(MACHINE_PHASE_SECONDS[machine][id].end).toBe(PHASE_EDGES[machine][index + 1]);
        expect(machineSeconds(machine, UNIT_EDGES[index])).toBeCloseTo(PHASE_EDGES[machine][index]);
      });
      expect(BREW_SECONDS[machine]).toBe(PHASE_EDGES[machine][4]);
    });
  });

  it('derives the drip times from the heater power', () => {
    expect(DRIP_BED_SOAKED_S).toBe(77);
    expect(DRIP_FIRST_DROP_S).toBe(90);
    expect(DRIP_EMPTY_S).toBe(422);
  });

  it('inverts the map', () => {
    MACHINE_IDS.forEach((machine) => {
      for (let units = 0; units < CYCLE_UNITS; units += 37) {
        expect(unitsAtSeconds(machine, machineSeconds(machine, units))).toBeCloseTo(units, 6);
      }
    });
  });

  it('runs each clock forward through the loop', () => {
    MACHINE_IDS.forEach((machine) => {
      let last = -1;
      for (let units = 0; units < CYCLE_UNITS; units += 5) {
        const seconds = machineSeconds(machine, units);
        expect(seconds).toBeGreaterThan(last);
        last = seconds;
      }
    });
  });
});
