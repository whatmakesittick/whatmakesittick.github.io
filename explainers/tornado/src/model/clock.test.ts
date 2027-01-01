import { describe, expect, it } from 'vitest';
import { MOMENT_IDS, PHASE_IDS, PRESET_IDS, SHOWN_MOMENT_IDS } from '../ids';
import {
  CYCLE,
  HELD_PRESETS,
  LAST_MINUTE,
  LOCAL_OFFSET_MINUTES,
  MOMENTS,
  PHASE_SPANS,
  REST_UNITS,
  minutesAt,
  phaseAt,
  shownMomentAt,
  unitAt,
  unitOf,
  utcMsAt,
} from './clock';

function localTime(unit: number): string {
  const ms = utcMsAt(minutesAt(unit) + LOCAL_OFFSET_MINUTES);
  return new Date(Math.round(ms / 1000) * 1000).toISOString().slice(11, 16);
}

describe('clock', () => {
  it('runs from half past three to shortly after the end, without a gap between the phases', () => {
    expect([localTime(0), localTime(CYCLE)]).toEqual(['15:30', '16:36']);
    expect(minutesAt(CYCLE)).toBe(LAST_MINUTE);
    PHASE_IDS.forEach((id, index) => {
      const [from, to] = PHASE_SPANS[id];
      expect(phaseAt(from)).toBe(id);
      expect(to).toBe(index < PHASE_IDS.length - 1 ? PHASE_SPANS[PHASE_IDS[index + 1]][0] : CYCLE);
    });
    expect(phaseAt(CYCLE)).toBe('after');
  });

  it('starts every phase at the local time the reader is told', () => {
    expect(PHASE_IDS.map((id) => localTime(PHASE_SPANS[id][0]))).toEqual([
      '15:30',
      '15:52',
      '16:06',
      '16:20',
      '16:30',
    ]);
  });

  it('always moves forward and finds its way back from minutes to units', () => {
    for (let unit = 0.5; unit <= CYCLE; unit += 0.5) {
      expect(minutesAt(unit)).toBeGreaterThan(minutesAt(unit - 0.5));
      expect(unitAt(minutesAt(unit))).toBeCloseTo(unit, 6);
    }
  });

  it('keeps the dated moments in order and in their phase', () => {
    const minutes = MOMENT_IDS.map((id) => MOMENTS[id]);
    expect(minutes).toEqual(minutes.toSorted((a, b) => a - b));
    expect(localTime(unitOf('cone'))).toBe('16:11');
    expect(localTime(unitOf('thinFunnel'))).toBe('16:02');
    expect(phaseAt(unitOf('hook'))).toBe('storm');
    expect(phaseAt(unitOf('hangingTip'))).toBe('wind');
    expect(phaseAt(unitOf('strongest'))).toBe('funnel');
    expect(phaseAt(unitOf('rope'))).toBe('rope');
  });

  it('knows which button fits the time', () => {
    SHOWN_MOMENT_IDS.forEach((id) => expect(shownMomentAt(unitOf(id))).toBe(id));
    expect(shownMomentAt(unitOf('rope'))).toBeNull();
  });

  it('gives every chapter a moment to rest at, and lets only the end run', () => {
    PRESET_IDS.forEach((id) => expect(REST_UNITS[id]).toBeLessThan(CYCLE));
    expect(PRESET_IDS.filter((id) => !HELD_PRESETS.includes(id))).toEqual(['end']);
  });
});
