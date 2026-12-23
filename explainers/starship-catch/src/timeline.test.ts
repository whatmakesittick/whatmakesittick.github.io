import { beforeAll, describe, expect, it } from 'vitest';
import { isFilled } from '@core/ui/page.testkit';
import { PHASE_IDS } from './ids';
import { ORBIT, ORBIT_END_S } from './model';
import { STARSHIP_CATCH_TIMELINE, describePhase, formatPhase, formatSpeed } from './timeline';
import { TEST_LOCALE, initTestLocale } from './ui/testing';

describe('starship catch timeline', () => {
  beforeAll(() => initTestLocale());

  it('runs once over 109 s in twelve phases at real time', () => {
    expect(STARSHIP_CATCH_TIMELINE).toMatchObject({
      cycle: 109,
      loop: false,
      step: 0.1,
      nudge: { fine: 0.5, coarse: 5 },
    });
    expect(STARSHIP_CATCH_TIMELINE.phases.map((phase) => phase.id)).toEqual([...PHASE_IDS]);
    expect(STARSHIP_CATCH_TIMELINE.rate(0.5)).toBe(0.5);
    expect(formatSpeed(0.5)).toBe('0.5x');
  });

  it('reads the mission clock in minutes for the booster and hours for the ship', () => {
    expect(formatPhase(58)).toBe('T+6 min 29 s');
    expect(formatPhase(ORBIT.start)).toBe('T+6 min 39 s');
    expect(formatPhase(ORBIT_END_S)).toBe('T+22 h 31 min 39 s');
    expect(formatPhase(101)).toBe('T+22 h 32 min 9 s');
  });

  it('names the phase in the scrubber text', () => {
    expect(describePhase(80)).toContain(TEST_LOCALE.timeline.detail.bellyFlop);
    expect(isFilled(describePhase(0))).toBe(true);
  });
});
