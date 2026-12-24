import { beforeAll, describe, expect, it } from 'vitest';
import { t } from '@core/i18n';
import { PHASE_IDS } from './ids';
import { phaseTone } from './theme';
import {
  BASE_TIMELINE,
  DEFAULT_CLOCK,
  createFireworkTimeline,
  describePhase,
  formatPhase,
  formatSpeed,
} from './timeline';
import type { ClockChoices } from './timeline';
import { initTestLocale } from './ui/testing';

function after(seconds: string): string {
  return t('timeline.clock', { seconds });
}

describe('firework timeline', () => {
  beforeAll(() => initTestLocale());

  it('runs once over 35 units in six toned phases', () => {
    expect(BASE_TIMELINE).toMatchObject({
      cycle: 35,
      loop: false,
      step: 0.05,
      nudge: { fine: 0.25, coarse: 1 },
      speed: { min: 0.1, max: 2, step: 0.05 },
    });
    expect(BASE_TIMELINE.phases.map(({ id }) => id)).toEqual([...PHASE_IDS]);
    expect(BASE_TIMELINE.phases[3]).toMatchObject({
      start: 19,
      end: 26,
      labelKey: 'timeline.phase.burst',
      jumpLabelKey: 'timeline.jump.burst',
      tone: phaseTone('burst'),
    });
    expect(BASE_TIMELINE.rate(0.5)).toBe(0.5);
  });

  it.each([
    [8, '0.009'],
    [10, '0.018'],
    [15.5, '2.8'],
    [19, '5.500'],
    [20, '5.504'],
    [26, '6.70'],
    [35, '7.95'],
  ])('reads the clock at unit %s in digits a reader can follow', (phase, seconds) => {
    expect(formatPhase(phase, DEFAULT_CLOCK)).toBe(after(seconds));
  });

  it('has no clock before the launch', () => {
    expect(formatPhase(0, DEFAULT_CLOCK)).toBe(t('timeline.before'));
    expect(formatPhase(5.95, DEFAULT_CLOCK)).toBe(t('timeline.before'));
    expect(formatPhase(6, DEFAULT_CLOCK)).toBe(after('0.000'));
  });

  it('describes every phase in words', () => {
    const described = PHASE_IDS.map((_, index) =>
      describePhase(BASE_TIMELINE.phases[index].start, DEFAULT_CLOCK),
    );
    PHASE_IDS.forEach((id, index) =>
      expect(described[index]).toContain(t(`timeline.detail.${id}`)),
    );
  });

  it('names the normal speed instead of multiplying by one', () => {
    expect(BASE_TIMELINE.speed.describe(1)).toBe(t('timeline.speedNormal'));
    expect(BASE_TIMELINE.speed.describe(0.5)).toBe(t('timeline.speedDescribe', { factor: '0.5' }));
    expect(formatSpeed(0.25)).toContain('0.25');
  });

  it('follows the fuse and the packing while the bands stay put', () => {
    let choices: ClockChoices = DEFAULT_CLOCK;
    const timeline = createFireworkTimeline(() => choices);
    const [burst, end] = [timeline.formatPhase(19), timeline.formatPhase(35)];
    choices = { fuse: 9, packing: 'heart', finale: null };
    expect(timeline.formatInputs?.()).toEqual([9, 'heart', false]);
    expect(timeline.formatPhase(19)).toBe(after('9.000'));
    expect([timeline.formatPhase(19), timeline.formatPhase(35)]).not.toEqual([burst, end]);
    expect(timeline.phases).toBe(BASE_TIMELINE.phases);
  });
});
