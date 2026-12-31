import { beforeAll, describe, expect, it } from 'vitest';
import { t } from '@core/i18n';
import { isFilled } from '@core/ui/page.testkit';
import { PHASE_IDS } from './ids';
import { CYCLE, unitOf } from './model';
import { THEME } from './theme';
import {
  BASE_TIMELINE,
  createVolcanoTimeline,
  describePhase,
  describePlaybackSpeed,
  formatPhase,
  formatPlaybackSpeed,
} from './timeline';
import type { Trial } from './timeline';
import { initTestLocale } from './ui/testing';

const LIVE: Trial = { launchMs: null, volcano: 'kilauea' };
const LAUNCHED: Trial = { launchMs: 60, volcano: 'kilauea' };
const IMAGINED: Trial = { launchMs: null, volcano: 'helens' };

describe('the timeline', () => {
  beforeAll(() => initTestLocale());

  it('is a loop with an even speed', () => {
    expect(BASE_TIMELINE).toMatchObject({
      cycle: CYCLE,
      step: 0.1,
      nudge: { fine: 0.5, coarse: 5 },
      speed: { min: 0.25, max: 3, step: 0.25 },
    });
    expect(BASE_TIMELINE.loop ?? true).toBe(true);
    [3, 33, 47, 60, 89].forEach((unit) => expect(BASE_TIMELINE.rate(2, unit)).toBe(2));
  });

  it('has four parts without a gap, each with a name and a chip', () => {
    const { phases } = BASE_TIMELINE;
    expect(phases.map(({ id }) => id)).toEqual([...PHASE_IDS]);
    expect(phases.map(({ start }) => start)).toEqual([0, 32, 48, 88]);
    expect(phases.map(({ end }) => end)).toEqual([32, 48, 88, CYCLE]);
    phases.forEach(({ id, labelKey, jumpLabelKey, tone }) => {
      expect(t(labelKey)).not.toBe(labelKey);
      expect(t(jumpLabelKey)).not.toBe(jumpLabelKey);
      expect(tone).toBe(THEME.phase[id as keyof typeof THEME.phase]);
    });
  });

  it('counts the quiet days in days and the rest in minutes', () => {
    expect(formatPhase(0)).toBe('24 January');
    expect(formatPhase(31.9)).toBe('14 February');
    expect(formatPhase(32.5)).toBe('14 February, 13:06');
    expect(formatPhase(unitOf('southTop'))).toBe('15 February, 15:51');
    expect(formatPhase(CYCLE)).toBe('16 February, 03:00');
  });

  it('says what happens at every moment', () => {
    for (let unit = 0; unit <= CYCLE; unit += 0.5) {
      expect(isFilled(describePhase(unit)), String(unit)).toBe(true);
    }
    expect(describePhase(60)).toContain(t('timeline.detail.fountain'));
  });

  it('shows no date for something that never happened', () => {
    expect(formatPhase(60, LAUNCHED)).toBe(t('timeline.trial'));
    expect(formatPhase(60, IMAGINED)).toBe(t('timeline.imagined'));
    expect(describePhase(60, IMAGINED)).toBe(t('timeline.imagined'));
  });

  it('writes its texts again when a trial starts or ends, but not for each step of it', () => {
    let trial = LIVE;
    const timeline = createVolcanoTimeline(() => trial);
    const inputs = [LIVE, LAUNCHED, { ...LAUNCHED, launchMs: 61 }, IMAGINED].map((next) => {
      trial = next;
      return timeline.formatInputs?.().join(' ');
    });
    expect(new Set(inputs).size).toBe(3);
    expect(inputs[1]).toBe(inputs[2]);
    expect(timeline.formatPhase(60)).toBe(t('timeline.imagined'));
  });

  it('says the speed', () => {
    expect(formatPlaybackSpeed(0.5)).toBe(t('timeline.speedValue', { factor: '0.5' }));
    expect(describePlaybackSpeed(2)).toBe(t('timeline.speedDescribe', { factor: '2' }));
  });
});
