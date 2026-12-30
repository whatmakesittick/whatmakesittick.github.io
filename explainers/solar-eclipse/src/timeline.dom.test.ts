import { beforeAll, describe, expect, it } from 'vitest';
import { t } from '@core/i18n';
import { isFilled } from '@core/ui/page.testkit';
import type { PhaseId, Run } from './ids';
import { EVENT_IDS } from './ids';
import { CYCLE, TARIFA_RUN, WORLD_RUN } from './model';
import { THEME } from './theme';
import {
  BASE_TIMELINE,
  createEclipseTimeline,
  describePhase,
  describePlaybackSpeed,
  formatPlaybackSpeed,
} from './timeline';
import { initTestLocale } from './ui/testing';

const AT_THE_TELESCOPE: readonly Run[] = [
  TARIFA_RUN,
  { ...TARIFA_RUN, place: 'luxor', moonKm: 400_000 },
  { ...TARIFA_RUN, place: 'paris' },
  { ...TARIFA_RUN, event: 'feb6', place: 'atlantic' },
];
const RUNS: readonly Run[] = [
  ...EVENT_IDS.map((event) => ({ ...WORLD_RUN, event })),
  ...AT_THE_TELESCOPE,
];

describe('the timeline', () => {
  beforeAll(() => initTestLocale());

  it('plays one eclipse and stops', () => {
    expect(BASE_TIMELINE).toMatchObject({
      cycle: CYCLE,
      loop: false,
      step: 0.1,
      nudge: { fine: 1, coarse: 5 },
      speed: { min: 0.25, max: 4, step: 0.25 },
    });
    expect(BASE_TIMELINE.rate(2, 40)).toBe(2);
    expect(BASE_TIMELINE.phases[2]).toEqual({
      id: 'africa',
      start: 26,
      end: 54,
      labelKey: 'timeline.phase.africa',
      jumpLabelKey: 'timeline.jump.africa',
      tone: THEME.phase.africa,
    });
  });

  it('covers the whole scrubber in every run, with a chip for each phase', () => {
    let run = WORLD_RUN;
    const timeline = createEclipseTimeline(() => run);
    RUNS.forEach((next) => {
      run = next;
      const { phases } = timeline;
      expect(timeline.phases).toBe(phases);
      expect(phases[0].start).toBe(0);
      expect(phases.at(-1)?.end).toBe(CYCLE);
      phases.slice(1).forEach(({ start }, index) => expect(start).toBe(phases[index].end));
      phases.forEach(({ id, start, labelKey, jumpLabelKey }) => {
        expect(t(labelKey)).not.toBe(labelKey);
        expect(t(jumpLabelKey)).not.toBe(jumpLabelKey);
        expect(describePhase(start, run)).toContain(t(`timeline.detail.${id as PhaseId}`));
        expect(isFilled(describePhase(start, run))).toBe(true);
      });
    });
  });

  it('writes its texts again for another run', () => {
    let run = WORLD_RUN;
    const timeline = createEclipseTimeline(() => run);
    const inputs = RUNS.map((next) => {
      run = next;
      return timeline.formatInputs?.().join(' ');
    });
    expect(new Set(inputs).size).toBe(RUNS.length);
  });

  it('says the speed', () => {
    expect(formatPlaybackSpeed(0.5)).toBe(t('timeline.speedValue', { factor: '0.5' }));
    expect(describePlaybackSpeed(2)).toBe(t('timeline.speedDescribe', { factor: '2' }));
  });
});
