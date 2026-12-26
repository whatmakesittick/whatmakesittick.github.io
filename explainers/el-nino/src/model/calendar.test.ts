import { describe, expect, it } from 'vitest';
import { MOMENT_IDS, PHASE_IDS } from '../ids';
import { CYCLE_MONTHS, MOMENTS, PHASES, SPEED_RANGE, calendarAt, phaseAt, rate } from './calendar';

const RUN_SECONDS = 48;

describe('calendar', () => {
  it('covers the two years with six phases that touch', () => {
    expect(PHASES.map(({ id }) => id)).toEqual(PHASE_IDS);
    expect(PHASES[0].start).toBe(0);
    expect(PHASES[PHASES.length - 1].end).toBe(CYCLE_MONTHS);
    PHASES.slice(1).forEach(({ start }, index) => expect(start).toBe(PHASES[index].end));
  });

  it('finds the phase at a month and keeps the last one at the end', () => {
    PHASES.forEach(({ id, start }) => expect(phaseAt(start)).toBe(id));
    expect(phaseAt(CYCLE_MONTHS)).toBe('snapBack');
  });

  it('puts each moment in its phase', () => {
    const phases = MOMENT_IDS.map((id) => phaseAt(MOMENTS[id]));
    expect(phases).toEqual(['peak', 'peak', 'snapBack', 'snapBack']);
  });

  it('names the calendar month', () => {
    expect(calendarAt(0)).toEqual({ year: 0, month: 0 });
    expect(calendarAt(MOMENTS.peak)).toEqual({ year: 0, month: 10 });
    expect(calendarAt(MOMENTS.tradesReturn)).toEqual({ year: 1, month: 4 });
    expect(calendarAt(CYCLE_MONTHS)).toEqual({ year: 1, month: 11 });
  });

  it('plays both years in under a minute', () => {
    expect(CYCLE_MONTHS / rate(SPEED_RANGE.default)).toBe(RUN_SECONDS);
  });
});
