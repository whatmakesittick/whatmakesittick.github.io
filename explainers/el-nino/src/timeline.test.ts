import { beforeAll, describe, expect, it } from 'vitest';
import { t } from '@core/i18n';
import { PHASE_IDS } from './ids';
import type { OceanChoices } from './ids';
import { phaseTone } from './theme';
import {
  BASE_TIMELINE,
  DEFAULT_CHOICES,
  createElNinoTimeline,
  describePhase,
  formatLongPhase,
  formatPhase,
} from './timeline';
import { initTestLocale } from './ui/testing';

const NORMAL: OceanChoices = { ...DEFAULT_CHOICES, year: 'normal' };
const LA_NINA: OceanChoices = { ...DEFAULT_CHOICES, year: 'la-nina' };
const ONE_WAVE: OceanChoices = { ...DEFAULT_CHOICES, waves: 'one' };
const WINDY: OceanChoices = { ...DEFAULT_CHOICES, wind: 3 };

describe('el nino timeline', () => {
  beforeAll(() => initTestLocale());

  it('runs once over 24 months in six toned phases', () => {
    expect(BASE_TIMELINE).toMatchObject({
      cycle: 24,
      loop: false,
      step: 0.05,
      nudge: { fine: 0.25, coarse: 1 },
      speed: { min: 0.25, max: 3, step: 0.25 },
    });
    expect(BASE_TIMELINE.phases.map(({ id }) => id)).toEqual([...PHASE_IDS]);
    expect(BASE_TIMELINE.phases[4]).toMatchObject({
      start: 13,
      end: 16.5,
      labelKey: 'timeline.phase.draining',
      jumpLabelKey: 'timeline.jump.draining',
      tone: phaseTone('draining'),
    });
  });

  it('plays the two years in 48 seconds at speed 1', () => {
    expect(BASE_TIMELINE.cycle / BASE_TIMELINE.rate(1)).toBe(48);
  });

  it.each([
    [0, 'Jan 1997', 'January 1997'],
    [0.95, 'Jan 1997', 'January 1997'],
    [1, 'Feb 1997', 'February 1997'],
    [10.5, 'Nov 1997', 'November 1997'],
    [12, 'Jan 1998', 'January 1998'],
    [16.5, 'May 1998', 'May 1998'],
    [24, 'Dec 1998', 'December 1998'],
  ])('dates month %s of the event', (phase, short, long) => {
    expect(formatPhase(phase, DEFAULT_CHOICES)).toBe(short);
    expect(formatLongPhase(phase, DEFAULT_CHOICES)).toBe(long);
  });

  it('counts the years of a run that never happened', () => {
    [NORMAL, LA_NINA, ONE_WAVE].forEach((choices) => {
      const early = t('timeline.otherYear', { month: 'November', year: '1' });
      expect(formatPhase(10.5, choices)).toBe(early);
      expect(formatLongPhase(10.5, choices)).toBe(early);
      expect(formatPhase(22.5, choices)).toBe(
        t('timeline.otherYear', { month: 'November', year: '2' }),
      );
    });
  });

  it('has no date for a settled ocean', () => {
    [WINDY, { ...NORMAL, wind: 0 }].forEach((choices) => {
      expect(formatPhase(10.5, choices)).toBe(t('timeline.settled'));
      expect(formatLongPhase(10.5, choices)).toBe(t('timeline.settled'));
      expect(describePhase(10.5, choices)).toBe(t('timeline.settled'));
    });
  });

  it('describes every phase of the event in words, and other runs by their month', () => {
    PHASE_IDS.forEach((id, index) => {
      const { start } = BASE_TIMELINE.phases[index];
      const described = describePhase(start, DEFAULT_CHOICES);
      expect(described).toContain(t(`timeline.detail.${id}`));
      expect(described).toContain(formatLongPhase(start, DEFAULT_CHOICES));
    });
    expect(describePhase(3, NORMAL)).toBe(formatPhase(3, NORMAL));
  });

  it('names the normal speed instead of multiplying by one', () => {
    expect(BASE_TIMELINE.speed.describe(1)).toBe(t('timeline.speedNormal'));
    expect(BASE_TIMELINE.speed.describe(0.5)).toBe(t('timeline.speedDescribe', { factor: '0.5' }));
    expect(BASE_TIMELINE.speed.format(1.25)).toBe(t('timeline.speedValue', { factor: '1.25' }));
  });

  it('shows the phases of the event only while it runs, also with a wind of its own', () => {
    let choices = DEFAULT_CHOICES;
    const timeline = createElNinoTimeline(() => choices);
    expect(timeline.phases).toHaveLength(6);
    choices = WINDY;
    expect(timeline.phases).toHaveLength(6);
    expect(timeline.formatInputs?.()).toEqual(['wind']);
    [NORMAL, LA_NINA, ONE_WAVE].forEach((other) => {
      choices = other;
      expect(timeline.phases).toEqual([
        { id: '', start: 0, end: 24, labelKey: '', jumpLabelKey: '', tone: phaseTone('tilted') },
      ]);
    });
    expect(timeline.formatInputs?.()).toEqual(['oneWave']);
  });
});
