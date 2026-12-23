import { beforeAll, describe, expect, it } from 'vitest';
import { isFilled } from '@core/ui/page.testkit';
import { PHASE_IDS } from './ids';
import { AIR_TAXI_TIMELINE, describePhase, formatPhase, formatSpeed } from './timeline';
import { TEST_LOCALE, initTestLocale } from './ui/testing';

describe('air taxi timeline', () => {
  beforeAll(() => initTestLocale());

  it('runs once over 167 s in nine phases at real time', () => {
    expect(AIR_TAXI_TIMELINE).toMatchObject({
      cycle: 167,
      loop: false,
      step: 0.1,
      nudge: { fine: 0.5, coarse: 5 },
    });
    expect(AIR_TAXI_TIMELINE.phases.map((phase) => phase.id)).toEqual([...PHASE_IDS]);
    expect(AIR_TAXI_TIMELINE.rate(0.5)).toBe(0.5);
    expect(isFilled(formatSpeed(0.5))).toBe(true);
  });

  it('reads the flight clock from lift-off to 10:00 at touchdown', () => {
    expect(formatPhase(3)).toBe(TEST_LOCALE.timeline.onPad);
    expect(formatPhase(6)).toContain('0:00');
    expect(formatPhase(60)).toContain('0:54');
    expect(formatPhase(164)).toContain('10:00');
  });

  it('names the phase and the time-lapse in the scrubber text', () => {
    expect(describePhase(50)).toContain(TEST_LOCALE.timeline.detail.handover);
    expect(describePhase(82)).toContain('56');
    expect(describePhase(60)).not.toContain('56');
    expect(isFilled(describePhase(0))).toBe(true);
  });
});
