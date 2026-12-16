import { describe, expect, it } from 'vitest';
import { toKgf } from '../model';
import { assemblyStateOf, liveReading } from './derived';
import { DEFAULT_VIEW } from './presets';

const CRUISE = { phase: 37, riderKg: 75, motors: 'all' } as const;

describe('live reading', () => {
  it('reads the check table in the cruise', () => {
    const { flight, battery } = liveReading(CRUISE);
    expect(flight.position[0]).toBeCloseTo(140, 0);
    expect(toKgf(flight.thrustN)).toBeCloseTo(130, 0);
    expect(battery.share).toBeCloseTo(0.94, 2);
  });

  it('remembers the last reading and follows a change of rider or motors', () => {
    const first = liveReading(CRUISE);
    expect(liveReading({ ...CRUISE })).toBe(first);
    const heavier = liveReading({ ...CRUISE, riderKg: 100 });
    expect(heavier).not.toBe(first);
    expect(heavier.flight.thrustN).toBeGreaterThan(first.flight.thrustN);
    expect(liveReading({ ...CRUISE, motors: 'oneOut' }).flight.stopped).toBe(0);
  });

  it('builds the assembly state from the store fields', () => {
    const state = assemblyStateOf({ ...CRUISE, playing: true, view: DEFAULT_VIEW });
    expect(state).toMatchObject({ phase: 37, playing: true, riderKg: 75, motors: 'all' });
    expect(state.flight).toBe(liveReading(CRUISE).flight);
  });
});
