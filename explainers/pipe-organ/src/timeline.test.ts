import { beforeAll, describe, expect, it } from 'vitest';
import { isFilled } from '@core/ui/page.testkit';
import { PHASE_IDS } from './ids';
import { PIPE_ORGAN_TIMELINE, describePhase, formatPhase, formatSpeed } from './timeline';
import { TEST_LOCALE, initTestLocale } from './ui/testing';

describe('pipe organ timeline', () => {
  beforeAll(() => initTestLocale());

  it('loops over 1000 units in five phases', () => {
    expect(PIPE_ORGAN_TIMELINE).toMatchObject({
      cycle: 1000,
      loop: true,
      step: 1,
      nudge: { fine: 5, coarse: 50 },
    });
    expect(PIPE_ORGAN_TIMELINE.phases.map((phase) => phase.id)).toEqual([...PHASE_IDS]);
  });

  it('takes 32 to 5 seconds a loop, 12 at the middle speed', () => {
    expect(PIPE_ORGAN_TIMELINE.rate(1)).toBeCloseTo(31.25, 5);
    expect(PIPE_ORGAN_TIMELINE.rate(3)).toBeCloseTo(1000 / 12, 5);
    expect(PIPE_ORGAN_TIMELINE.rate(5)).toBe(200);
    expect(formatSpeed(1)).toContain('32');
  });

  it('names the step and the detail of the phase', () => {
    expect(isFilled(formatPhase(700))).toBe(true);
    expect(describePhase(700)).toContain(TEST_LOCALE.timeline.detail.hold);
  });
});
