import { beforeAll, describe, expect, it } from 'vitest';
import { t } from '@core/i18n';
import { isFilled } from '@core/ui/page.testkit';
import { IMF_IDS } from './ids';
import type { ImfId, PhaseId } from './ids';
import { CYCLE } from './model';
import { THEME } from './theme';
import {
  BASE_TIMELINE,
  createAuroraTimeline,
  describePhase,
  describePlaybackSpeed,
  formatPlaybackSpeed,
} from './timeline';
import { initTestLocale } from './ui/testing';

describe('the timeline', () => {
  beforeAll(() => initTestLocale());

  it('plays one night and stops', () => {
    expect(BASE_TIMELINE).toMatchObject({
      cycle: CYCLE,
      loop: false,
      step: 0.1,
      nudge: { fine: 1, coarse: 5 },
    });
    expect(BASE_TIMELINE.rate(2, 40)).toBe(2);
    expect(BASE_TIMELINE.phases[1]).toMatchObject({
      id: 'snap',
      labelKey: 'timeline.phase.snap',
      jumpLabelKey: 'timeline.jump.snap',
      tone: THEME.phase.snap,
    });
  });

  it('covers the whole scrubber, with a chip for each phase', () => {
    const { phases } = BASE_TIMELINE;
    expect(phases[0].start).toBe(0);
    expect(phases.at(-1)?.end).toBe(CYCLE);
    phases.slice(1).forEach(({ start }, index) => expect(start).toBe(phases[index].end));
    phases.forEach(({ id, start, labelKey, jumpLabelKey }) => {
      expect(t(labelKey)).not.toBe(labelKey);
      expect(t(jumpLabelKey)).not.toBe(jumpLabelKey);
      expect(describePhase(start, 'south')).toContain(t(`timeline.detail.${id as PhaseId}`));
    });
  });

  it('describes a calm night while the wind points north', () => {
    let imf: ImfId = 'south';
    const timeline = createAuroraTimeline(() => imf);
    const described = IMF_IDS.map((next) => {
      imf = next;
      return [timeline.describePhase(60), timeline.formatInputs?.().join(' ')];
    });
    expect(described[0]).not.toEqual(described[1]);
    expect(described[1][0]).toContain(t('timeline.detail.calm'));
    described.flat().forEach((text) => expect(isFilled(text ?? '')).toBe(true));
  });

  it('names the arc quiet all night while the wind points north, with nothing to jump to', () => {
    let imf: ImfId = 'north';
    const timeline = createAuroraTimeline(() => imf);
    const calm = timeline.phases;
    expect(calm).toEqual([
      {
        id: 'quiet',
        start: 0,
        end: CYCLE,
        labelKey: 'timeline.phase.quiet',
        jumpLabelKey: '',
        tone: THEME.phase.quiet,
      },
    ]);
    expect(timeline.phases).toBe(calm);
    imf = 'south';
    expect(timeline.phases).toHaveLength(BASE_TIMELINE.phases.length);
  });

  it('says the speed', () => {
    expect(formatPlaybackSpeed(0.5)).toBe(t('timeline.speedValue', { factor: '0.5' }));
    expect(describePlaybackSpeed(2)).toBe(t('timeline.speedDescribe', { factor: '2' }));
  });
});
