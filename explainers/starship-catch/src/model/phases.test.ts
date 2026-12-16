import { describe, expect, it } from 'vitest';
import { MOMENT_IDS, PHASE_IDS } from '../ids';
import {
  CYCLE_SECONDS,
  MOMENTS,
  PHASE_RANGES,
  RUN_STARTS,
  SHIP_CATCH_S,
  phaseAt,
  vehicleAt,
} from './phases';

const EXPECTED_STARTS = [0, 32, 38, 43, 55, 58, 68, 71, 83, 93, 98, 101];

describe('phases', () => {
  it('splits the 109 s timeline into the spec phases', () => {
    expect(CYCLE_SECONDS).toBe(109);
    expect(PHASE_IDS.map((id) => PHASE_RANGES[id].start)).toEqual(EXPECTED_STARTS);
    PHASE_IDS.slice(1).forEach((id, index) =>
      expect(PHASE_RANGES[id].start).toBe(PHASE_RANGES[PHASE_IDS[index]].end),
    );
  });

  it('finds the phase at the scrubber and keeps the last one at the end', () => {
    PHASE_IDS.forEach((id) => expect(phaseAt(PHASE_RANGES[id].start)).toBe(id));
    expect(phaseAt(CYCLE_SECONDS)).toBe('shipHang');
  });

  it('places the moments inside the runs', () => {
    expect(MOMENT_IDS.map((id) => MOMENTS[id])).toEqual([32, 38, 43, 55, 58, 84, 89, 93, 98, 101]);
    expect(SHIP_CATCH_S).toBe(101);
  });

  it('derives the vehicle from the phase', () => {
    expect(vehicleAt(RUN_STARTS.booster)).toBe('booster');
    expect(vehicleAt(68.9)).toBe('booster');
    expect(vehicleAt(69.2)).toBe('ship');
    expect(vehicleAt(RUN_STARTS.ship)).toBe('ship');
  });
});
