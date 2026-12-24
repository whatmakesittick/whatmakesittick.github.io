import { describe, expect, it } from 'vitest';
import { MOMENT_IDS, PHASE_IDS } from '../ids';
import { WALKS, repairClock } from './clock';
import { orbitAt } from './orbit';
import {
  CYCLE_UNITS,
  LOOP_RETURNS,
  MOMENT_SPANS,
  PHASES,
  PUMP_STOPS,
  isLoopStopped,
  phaseAt,
  sameLightRunning,
} from './phases';
import { momentAt } from './playback';

const EVERY_UNIT = Array.from({ length: CYCLE_UNITS + 1 }, (_, unit) => unit);

describe('phases', () => {
  it('follow each other without a gap', () => {
    expect(PHASES.map(({ id }) => id)).toEqual([...PHASE_IDS]);
    PHASES.forEach(({ start }, i) => expect(start).toBe(i === 0 ? 0 : PHASES[i - 1].end));
    expect(phaseAt(CYCLE_UNITS)).toBe('restart');
  });

  it('keep every moment in its own window', () => {
    const spans = MOMENT_IDS.map((id) => MOMENT_SPANS[id]);
    spans.forEach(({ start, end }, i) => {
      expect(end).toBeGreaterThan(start);
      if (i > 0) expect(start).toBeGreaterThanOrEqual(spans[i - 1].end);
    });
    expect(momentAt(MOMENT_SPANS.pumpOut.start)).toBe('pumpOut');
    expect(momentAt(30)).toBeUndefined();
  });

  it('go back to the same light with the loop running', () => {
    EVERY_UNIT.filter(isLoopStopped).forEach((unit) => {
      const running = sameLightRunning(unit);
      expect(running).toBeGreaterThanOrEqual(5);
      expect(running).toBeLessThan(25);
      expect(orbitAt(running).angle).toBeCloseTo(orbitAt(unit).angle);
    });
  });
});

describe('repair clock', () => {
  it('never runs backwards', () => {
    const minutes = EVERY_UNIT.filter((unit) => unit >= PUMP_STOPS).map(
      (unit) => repairClock(unit).minutes,
    );
    minutes.slice(1).forEach((value, i) => expect(value).toBeGreaterThan(minutes[i]));
  });

  it('puts the spacewalks on days ten and thirteen with their lengths of 2013', () => {
    const [first, second] = WALKS.map(({ start, end }) => ({
      from: repairClock(start),
      last: repairClock(end - 1e-6).outside,
    }));
    expect(first.from).toMatchObject({ kind: 'walk', day: 10, outside: 0 });
    expect(second.from).toMatchObject({ kind: 'walk', day: 13, outside: 0 });
    expect(first.last).toBeCloseTo(5 * 60 + 28, 1);
    expect(second.last).toBeCloseTo(7 * 60 + 30, 1);
  });

  it('counts in the unit that fits', () => {
    expect(repairClock(0).kind).toBe('before');
    expect(repairClock(50).kind).toBe('minutes');
    expect(repairClock(62).kind).toBe('hours');
    expect(repairClock(71).kind).toBe('day');
    expect(repairClock(LOOP_RETURNS).kind).toBe('day');
  });
});
