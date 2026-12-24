import { describe, expect, it } from 'vitest';
import { BEAT_IDS, MOMENT_IDS, PACKING_IDS, PHASE_IDS, PRESET_IDS } from '../ids';
import { FUSE, TUBE_EXIT_AT } from './flight';
import { starList } from './packing';
import {
  BEATS,
  BURST_FROM,
  CYCLE_UNITS,
  FLASH,
  LAUNCH_FROM,
  MOMENTS,
  OPEN_FROM,
  PHASES,
  STILLS,
  TUBE_EXIT,
  beatAt,
  burstAge,
  clockAt,
  flashAt,
  phaseAt,
  realTimeRate,
  timingOf,
} from './phases';

const SCRUBBER_STEP = 0.05;
const FUSES = [FUSE.min, 3.3, FUSE.default, 7.1, FUSE.max];

function units(from: number): number[] {
  const count = Math.round((CYCLE_UNITS - from) / SCRUBBER_STEP);
  return Array.from({ length: count + 1 }, (_, index) => from + index * SCRUBBER_STEP);
}

function risesThenFalls(values: readonly number[]): boolean {
  const peak = values.indexOf(Math.max(...values));
  return values.every((value, index) => {
    if (index === 0) return true;
    return index <= peak ? value >= values[index - 1] : value <= values[index - 1];
  });
}

describe('phases', () => {
  it('covers the run without gaps, in order', () => {
    [PHASES, BEATS].forEach((spans) => {
      expect(spans[0].start).toBe(0);
      expect(spans[spans.length - 1].end).toBe(CYCLE_UNITS);
      spans.slice(1).forEach((span, index) => expect(span.start).toBe(spans[index].end));
    });
    expect(PHASES.map(({ id }) => id)).toEqual([...PHASE_IDS]);
    expect(BEATS.map(({ id }) => id)).toEqual([...BEAT_IDS]);
  });

  it('keeps the last phase and beat at the very end', () => {
    expect(phaseAt(CYCLE_UNITS)).toBe('fade');
    expect(beatAt(CYCLE_UNITS)).toBe('fade');
    expect(beatAt(BURST_FROM)).toBe('crack');
    expect(phaseAt(OPEN_FROM)).toBe('burst');
  });

  it('has no clock before the launch and one that only moves forward after it', () => {
    FUSES.forEach((fuse) =>
      PACKING_IDS.forEach((packing) => {
        const timing = timingOf({ fuse, packing });
        expect(clockAt(LAUNCH_FROM - SCRUBBER_STEP, timing)).toBeNull();
        expect(clockAt(LAUNCH_FROM, timing)).toBe(0);
        const clocks = units(LAUNCH_FROM).map((unit) => clockAt(unit, timing) ?? 0);
        clocks.slice(1).forEach((clock, index) => expect(clock).toBeGreaterThan(clocks[index]));
        expect(clockAt(TUBE_EXIT, timing)).toBeCloseTo(TUBE_EXIT_AT, 9);
        expect(clockAt(BURST_FROM, timing)).toBeCloseTo(fuse, 9);
      }),
    );
  });

  it('plays the burst at the same pace for every delay', () => {
    units(BURST_FROM).forEach((unit) => {
      const ages = FUSES.map((fuse) => burstAge(unit, timingOf({ fuse, packing: 'ball' })) ?? 0);
      ages.forEach((age) => expect(age).toBeCloseTo(ages[0], 9));
    });
    expect(burstAge(BURST_FROM - 1, timingOf({ fuse: FUSE.min, packing: 'ball' }))).toBeNull();
  });

  it('reports the pace the clock really runs at', () => {
    const timing = timingOf({ fuse: FUSE.default, packing: 'ball' });
    [7, 11, 15, 20, 23, 28, 33].forEach((unit) => {
      const measured = (clockAt(unit + 0.1, timing) ?? 0) - (clockAt(unit, timing) ?? 0);
      expect(measured / 0.1).toBeCloseTo(realTimeRate(unit, timing) ?? 0, 6);
    });
    expect(realTimeRate(0, timing)).toBeNull();
  });

  it('puts every moment and still inside the run', () => {
    MOMENT_IDS.forEach((id) => expect(MOMENTS[id]).toBeLessThan(CYCLE_UNITS));
    PRESET_IDS.forEach((id) => expect(STILLS[id]).toBeLessThan(CYCLE_UNITS));
    PRESET_IDS.forEach((id) => expect(flashAt(STILLS[id])).toBe(0));
  });

  it('flashes once in the whole run, softly', () => {
    const strengths = units(0).map(flashAt);
    expect(risesThenFalls(strengths)).toBe(true);
    expect(Math.max(...strengths)).toBeCloseTo(1, 6);
    expect(flashAt(BURST_FROM)).toBe(0);
    expect(flashAt(FLASH.gone)).toBe(0);
    expect(FLASH.peak - FLASH.from).toBeGreaterThanOrEqual(0.4);
  });

  it('rests on the open burst before the first inner star changes colour', () => {
    const timing = timingOf({ fuse: FUSE.default, packing: 'double' });
    const age = burstAge(MOMENTS.ballOpen, timing) ?? Infinity;
    const inner = starList('double').filter(({ layer }) => layer === 'inner');
    expect(age).toBeLessThan(Math.min(...inner.map(({ changeAt }) => changeAt)));
  });
});
